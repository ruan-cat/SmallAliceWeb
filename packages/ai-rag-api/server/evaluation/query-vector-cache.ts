import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";

/** 单条查询向量缓存记录（JSONL 一行一条）。 */
export type QueryVectorCacheRecord = {
	key: string;
	embedding: number[];
	model: string;
	createdAt: string;
};

/** 查询向量缓存对外句柄。 */
export type QueryVectorCache = {
	wrapCreateEmbedding: (createEmbedding: (query: string) => Promise<number[]>) => (query: string) => Promise<number[]>;
	getStats: () => { hits: number; misses: number };
};

/** 计算缓存 key：embedding 模型名 + NUL 分隔符 + 查询文本的 sha256 十六进制串。 */
export function computeQueryVectorCacheKey(model: string, queryText: string): string {
	return createHash("sha256").update(`${model}\u0000${queryText}`, "utf8").digest("hex");
}

/** 判断向量是否有效：非空、全部为有限数值。 */
function isValidEmbedding(value: unknown): value is number[] {
	return (
		Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "number" && Number.isFinite(item))
	);
}

/** 从 JSONL 文本恢复缓存；损坏或字段不合法的行跳过并 warn，不阻断评估。 */
function parseCacheLines(text: string, expectedModel: string): Map<string, number[]> {
	const cache = new Map<string, number[]>();
	for (const [index, line] of text.split(/\r?\n/).entries()) {
		if (!line.trim()) continue;
		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch {
			console.warn(`[query-vector-cache] 跳过第 ${index + 1} 行无法解析的缓存记录。`);
			continue;
		}
		if (
			typeof parsed !== "object" ||
			parsed === null ||
			typeof (parsed as QueryVectorCacheRecord).key !== "string" ||
			(parsed as QueryVectorCacheRecord).model !== expectedModel ||
			!isValidEmbedding((parsed as QueryVectorCacheRecord).embedding)
		) {
			console.warn(`[query-vector-cache] 跳过第 ${index + 1} 行字段不合法的缓存记录。`);
			continue;
		}
		cache.set((parsed as QueryVectorCacheRecord).key, (parsed as QueryVectorCacheRecord).embedding);
	}
	return cache;
}

/** 创建本地持久化的查询向量缓存，命中复用、未命中写入 JSONL。 */
export function createQueryVectorCache(options: { filePath: string; model: string }): QueryVectorCache {
	const { filePath, model } = options;
	const cache = new Map<string, number[]>();
	const stats = { hits: 0, misses: 0 };
	let loaded: Promise<void> | undefined;
	let writeChain: Promise<void> = Promise.resolve();

	/** 启动时加载已有缓存（重复调用安全）。 */
	function load(): Promise<void> {
		if (!loaded) {
			loaded = readFile(filePath, "utf8")
				.then((text) => {
					for (const [key, embedding] of parseCacheLines(text, model)) cache.set(key, embedding);
				})
				.catch((error: unknown) => {
					if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return;
					console.warn(
						`[query-vector-cache] 读取缓存失败，本次从空缓存开始: ${error instanceof Error ? error.message : String(error)}`,
					);
				});
		}
		return loaded;
	}

	/** 将未命中结果追加写入 JSONL，串行化写入避免并发交错；写入失败仅 warn，不阻断评估。 */
	async function appendRecord(record: QueryVectorCacheRecord): Promise<void> {
		writeChain = writeChain
			.then(async () => {
				await mkdir(dirname(filePath), { recursive: true });
				await appendFile(filePath, `${JSON.stringify(record)}\n`, "utf8");
			})
			.catch((error: unknown) => {
				console.warn(
					`[query-vector-cache] 写入缓存失败（不影响本次评估）: ${error instanceof Error ? error.message : String(error)}`,
				);
			});
		await writeChain;
	}

	return {
		wrapCreateEmbedding(createEmbedding) {
			return async (query) => {
				await load();
				const key = computeQueryVectorCacheKey(model, query);
				const hit = cache.get(key);
				if (hit) {
					stats.hits += 1;
					return hit;
				}
				const embedding = await createEmbedding(query);
				if (!isValidEmbedding(embedding)) {
					throw new TypeError("embedding provider 返回的向量为空或包含非有限数值。");
				}
				cache.set(key, embedding);
				stats.misses += 1;
				await appendRecord({
					key,
					embedding,
					model,
					createdAt: new Date().toISOString(),
				});
				return embedding;
			};
		},
		getStats() {
			return { ...stats };
		},
	};
}
