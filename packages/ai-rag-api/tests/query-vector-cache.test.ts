import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
	computeQueryVectorCacheKey,
	createQueryVectorCache,
	type QueryVectorCacheRecord,
} from "../server/evaluation/query-vector-cache";

const temporaryDirectories: string[] = [];
const model = "test-embedding-model";

/** 创建会在测试结束后移除的临时缓存目录。 */
async function createTemporaryCache() {
	const directory = await mkdtemp(join(tmpdir(), "ai-rag-query-cache-"));
	temporaryDirectories.push(directory);
	return { directory, filePath: join(directory, "nested", "query-vector-cache.jsonl") };
}

afterEach(async () => {
	await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })));
});

describe("query-vector-cache", () => {
	test("首次调用 miss 并持久化，同 question 二次运行命中且 provider 零调用", async () => {
		const { filePath } = await createTemporaryCache();
		const createEmbedding = vi.fn(async (_query: string) => [0.1, 0.2, 0.3]);

		const firstCache = createQueryVectorCache({ filePath, model });
		const firstEmbedding = await firstCache.wrapCreateEmbedding(createEmbedding)("指南是什么？");
		expect(firstEmbedding).toEqual([0.1, 0.2, 0.3]);
		expect(createEmbedding).toHaveBeenCalledTimes(1);
		expect(firstCache.getStats()).toEqual({ hits: 0, misses: 1 });

		const expectedKey = computeQueryVectorCacheKey(model, "指南是什么？");
		const persisted = JSON.parse((await readFile(filePath, "utf8")).trim()) as QueryVectorCacheRecord;
		expect(persisted).toMatchObject({
			key: expectedKey,
			embedding: [0.1, 0.2, 0.3],
			model,
		});
		expect(persisted.createdAt).toBeTruthy();

		const secondCache = createQueryVectorCache({ filePath, model });
		const secondEmbedding = await secondCache.wrapCreateEmbedding(createEmbedding)("指南是什么？");
		expect(secondEmbedding).toEqual([0.1, 0.2, 0.3]);
		expect(createEmbedding).toHaveBeenCalledTimes(1);
		expect(secondCache.getStats()).toEqual({ hits: 1, misses: 0 });
	});

	test("不同模型对同一问题视为未命中", async () => {
		const { filePath } = await createTemporaryCache();
		const createEmbedding = vi.fn(async (_query: string) => [0.4, 0.5]);
		const firstCache = createQueryVectorCache({ filePath, model });
		await firstCache.wrapCreateEmbedding(createEmbedding)("指南是什么？");
		await expect(readFile(filePath, "utf8")).resolves.toContain(computeQueryVectorCacheKey(model, "指南是什么？"));

		const differentModelCache = createQueryVectorCache({ filePath, model: "another-embedding-model" });
		await differentModelCache.wrapCreateEmbedding(createEmbedding)("指南是什么？");
		expect(createEmbedding).toHaveBeenCalledTimes(2);
		expect(differentModelCache.getStats()).toEqual({ hits: 0, misses: 1 });
	});

	test("损坏的缓存行被跳过而不崩溃，合法行仍可命中", async () => {
		const { filePath } = await createTemporaryCache();
		const valid: QueryVectorCacheRecord = {
			key: computeQueryVectorCacheKey(model, "有效问题"),
			embedding: [1, 2, 3],
			model,
			createdAt: "2026-11-28T00:00:00.000Z",
		};
		await mkdir(dirname(filePath), { recursive: true });
		await writeFile(
			filePath,
			[`{not json`, `${JSON.stringify({ key: "bad", model, embedding: [] })}`, JSON.stringify(valid)].join("\n"),
			"utf8",
		);

		const createEmbedding = vi.fn(async (_query: string) => [9]);
		const cache = createQueryVectorCache({ filePath, model });
		const result = await cache.wrapCreateEmbedding(createEmbedding)("有效问题");
		expect(result).toEqual([1, 2, 3]);
		expect(createEmbedding).not.toHaveBeenCalled();
		expect(cache.getStats()).toEqual({ hits: 1, misses: 0 });
	});

	test("provider 返回的空向量不缓存", async () => {
		const { filePath } = await createTemporaryCache();
		const createEmbedding = vi.fn(async (_query: string) => [] as number[]);
		const cache = createQueryVectorCache({ filePath, model });
		await expect(cache.wrapCreateEmbedding(createEmbedding)("空向量问题")).rejects.toThrow(TypeError);
		await expect(readFile(filePath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
		expect(cache.getStats()).toEqual({ hits: 0, misses: 0 });
	});
});
