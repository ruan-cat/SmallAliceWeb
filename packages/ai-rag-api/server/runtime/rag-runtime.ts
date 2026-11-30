import { resolve } from "node:path";
import postgres from "postgres";
import { createNeonQueryClient, type QuerySqlClient } from "./neon-query";
import { getActiveRagLlmConfig, resolveActiveRagLlmConfig } from "../../src/llm-config";
import { createEvaluationRunsRepository } from "../evaluation/runs-repository";
import { createLlmReranker } from "../reranker/llm-reranker";
import { createAiSdkRerankerClient } from "../reranker/llm-reranker-client";
import { createCloudflareEmbeddingProvider } from "../providers/cloudflare-embedding";
import { createPostgresSearchProvider } from "../search/postgres-search";
import { createKnowledgeSyncService, type SyncSqlExecutor } from "../services/knowledge-sync";
import { scanKnowledgeSources } from "../services/knowledge-source";
import { createAnthropicChatStream } from "../services/anthropic-chat";
import { createOpenAiChatStream } from "../services/openai-chat";
import { createRagRuntimeContext, type RagRuntimeContext, type RagRuntimeProviderFactories } from "./rag-assembly";

const requiredConfigFields = [
	"databaseUrl",
	"syncDatabaseUrl",
	"embeddingModel",
	"cloudflareAccountId",
	"cloudflareApiToken",
	"knowledgeSyncToken",
	"cronSecret",
] as const;

const cloudflareQueryFields = ["databaseUrl", "embeddingModel", "cloudflareAccountId", "cloudflareApiToken"] as const;

function runtimeDirectory(): string {
	if (typeof process.cwd === "function") return process.cwd();
	return "/";
}

/** Worker 的 process.cwd 可能不存在；绝对路径不再交给会调用 cwd 的 path.resolve。 */
function resolveDirectory(...parts: string[]): string {
	if (typeof process.cwd === "function") return resolve(...parts);
	const joined = parts.filter(Boolean).join("/").replaceAll(/\/+/g, "/");
	return joined.startsWith("/") ? joined : `/${joined}`;
}

/** Nitro 与本地 CLI 共享的已解析 RAG 私有配置。 */
export type ResolvedRagConfig = {
	databaseUrl: string;
	syncDatabaseUrl: string;
	embeddingModel: string;
	rerankerMode: "disabled" | "noop" | "llm";
	rerankerProvider: string;
	rerankerModel: string;
	rerankerVersion: string;
	rerankerCandidateLimit: number;
	rerankerMaxInputTokens: number;
	rerankerTimeoutMs: number;
	rerankerMaxCostUsd: number;
	/** 主 reranker 失败时降级的备用模型；空串表示不降级。 */
	rerankerFallbackModel: string;
	rerankerMaxRetries: number;
	rerankerCostPer1kTokens: number;
	/** 对话检索条数缺省值；配置缺失时保持旧行为 top_k=5。 */
	chatTopK?: number;
	/** 检索分数阈值；undefined 表示阈值过滤关闭（旧行为）。 */
	scoreThreshold?: number;
	cloudflareAccountId: string;
	cloudflareApiToken: string;
	openaiApiKey: string;
	anthropicApiKey: string;
	knowledgeSyncToken: string;
	cronSecret: string;
	knowledgeSourceRoot: string;
	repositoryRoot: string;
	public: { apiBase: string };
};

type SyncSqlClient = {
	unsafe: (statement: string, parameters?: readonly unknown[]) => Promise<readonly Record<string, unknown>[]>;
	begin?: <T>(callback: (transaction: SyncSqlClient) => Promise<T>) => Promise<T>;
};

type ReservableSyncSqlClient = {
	reserve: () => Promise<SyncSqlClient & { release: () => void | Promise<void> }>;
	end: (options?: { timeout?: number }) => Promise<void>;
};

/** 将任意 Nitro/plain-object 配置映射为统一 RAG 配置形状。 */
export function resolveRagRuntimeConfig(raw: Record<string, unknown>): ResolvedRagConfig {
	return {
		databaseUrl: String(raw.databaseUrl ?? ""),
		syncDatabaseUrl: String(raw.syncDatabaseUrl ?? ""),
		embeddingModel: String(raw.embeddingModel ?? ""),
		rerankerMode: raw.rerankerMode === "llm" || raw.rerankerMode === "noop" ? raw.rerankerMode : "disabled",
		rerankerProvider: String(raw.rerankerProvider ?? ""),
		rerankerModel: String(raw.rerankerModel ?? ""),
		rerankerVersion: String(raw.rerankerVersion ?? ""),
		rerankerCandidateLimit: toPositiveInteger(raw.rerankerCandidateLimit, 10),
		rerankerMaxInputTokens: toPositiveInteger(raw.rerankerMaxInputTokens, 2000),
		rerankerTimeoutMs: toPositiveInteger(raw.rerankerTimeoutMs, 10000),
		rerankerMaxCostUsd: toNonNegativeNumber(raw.rerankerMaxCostUsd, 0),
		rerankerFallbackModel: String(raw.rerankerFallbackModel ?? ""),
		rerankerMaxRetries: toNonNegativeInteger(raw.rerankerMaxRetries, 1),
		rerankerCostPer1kTokens: toNonNegativeNumber(raw.rerankerCostPer1kTokens, 0),
		chatTopK: Math.min(toPositiveInteger(raw.chatTopK, 5), 20),
		scoreThreshold: toOptionalUnitIntervalNumber(raw.scoreThreshold),
		cloudflareAccountId: String(raw.cloudflareAccountId ?? ""),
		cloudflareApiToken: String(raw.cloudflareApiToken ?? ""),
		openaiApiKey: String(raw.openaiApiKey ?? ""),
		anthropicApiKey: String(raw.anthropicApiKey ?? ""),
		knowledgeSyncToken: String(raw.knowledgeSyncToken ?? ""),
		cronSecret: String(raw.cronSecret ?? ""),
		knowledgeSourceRoot: String(raw.knowledgeSourceRoot ?? ""),
		repositoryRoot: String(raw.repositoryRoot ?? ""),
		public: (raw.public as ResolvedRagConfig["public"]) ?? { apiBase: "/v1" },
	};
}

function toPositiveInteger(value: unknown, fallback: number): number {
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function toNonNegativeInteger(value: unknown, fallback: number): number {
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function toNonNegativeNumber(value: unknown, fallback: number): number {
	const parsed = Number(value);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/** 仅在配置提供有效 [0,1] 分值时开启阈值，空值/越界值一律视为关闭。 */
function toOptionalUnitIntervalNumber(value: unknown): number | undefined {
	if (value === undefined || value === null || value === "") return undefined;
	const parsed = Number(value);
	return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : undefined;
}

/** 适配保留数据库连接的事务接口。 */
export function createSyncExecutor(client: SyncSqlClient): SyncSqlExecutor {
	const transactionExecutor = (transaction: SyncSqlClient): SyncSqlExecutor => ({
		execute: (statement, parameters) => transaction.unsafe(statement, parameters),
		transaction: async () => {
			throw new Error("nested sync transaction is not supported");
		},
	});
	return {
		execute: (statement, parameters) => client.unsafe(statement, parameters),
		transaction: async (callback) => {
			if (client.begin) return client.begin(async (transaction) => callback(transactionExecutor(transaction)));
			await client.unsafe("BEGIN");
			try {
				const result = await callback(transactionExecutor(client));
				await client.unsafe("COMMIT");
				return result;
			} catch (error) {
				try {
					await client.unsafe("ROLLBACK");
				} catch {}
				throw error;
			}
		},
	};
}

/** 为每轮同步创建独立 non-pooled session，保持 advisory lock 真实互斥。 */
export function createReservedSyncExecutor(createClient: () => ReservableSyncSqlClient): SyncSqlExecutor {
	return {
		execute: async () => {
			throw new Error("同步执行器必须先保留数据库会话。");
		},
		transaction: async () => {
			throw new Error("同步执行器必须先保留数据库会话。");
		},
		reserve: async () => {
			const client = createClient();
			const reserved = await client.reserve();
			const executor = createSyncExecutor(reserved);
			return {
				...executor,
				release: async () => {
					try {
						await reserved.release();
					} finally {
						await client.end({ timeout: 5 });
					}
				},
			};
		},
	};
}

/** 创建 HTTP plugin 与本地 CLI 共用的真实 RAG runtime。 */
export async function createRagRuntime(
	config: ResolvedRagConfig,
	options: { queryDriver?: "postgres" | "neon" } = {},
): Promise<RagRuntimeContext & { close: () => Promise<void> }> {
	const queryDriver = options.queryDriver ?? "postgres";
	const requiredFields = queryDriver === "neon" ? cloudflareQueryFields : requiredConfigFields;
	const missing = requiredFields.filter((field) => !config[field].trim());
	if (missing.length) throw new Error(`RAG 运行时配置不完整，缺失字段: ${missing.join(", ")}`);
	resolveActiveRagLlmConfig(config);
	const repositoryRoot = resolveDirectory(config.repositoryRoot || runtimeDirectory());
	const sourceRoot = resolveDirectory(config.knowledgeSourceRoot || resolveDirectory(repositoryRoot, "docs", "docx"));
	if (sourceRoot !== resolveDirectory(repositoryRoot, "docs", "docx"))
		throw new Error("NITRO_KNOWLEDGE_SOURCE_ROOT 必须指向 repositoryRoot/docs/docx。");
	const sql: QuerySqlClient =
		queryDriver === "neon" ? createNeonQueryClient(config.databaseUrl) : postgres(config.databaseUrl);
	const embedding = createCloudflareEmbeddingProvider({
		accountId: config.cloudflareAccountId,
		apiToken: config.cloudflareApiToken,
		model: config.embeddingModel,
	});
	const factories: RagRuntimeProviderFactories = {
		createDatabase: () =>
			createPostgresSearchProvider({
				execute: (statement, parameters) => sql.unsafe(statement, [...parameters] as Parameters<typeof sql.unsafe>[1]),
			}),
		createEmbedding: () => ({
			createEmbedding: (query) => embedding.createEmbedding(query).then((value) => [...value]),
		}),
		createModel: ({ apiKey, provider }) => ({
			stream:
				provider.protocol === "anthropic-messages"
					? createAnthropicChatStream({ ...provider, apiKey })
					: createOpenAiChatStream({ ...provider, apiKey }),
		}),
		createSync: () =>
			createKnowledgeSyncService({
				executor: createReservedSyncExecutor(
					() => postgres(config.syncDatabaseUrl) as unknown as ReservableSyncSqlClient,
				),
				embedding: {
					createEmbedding: (query) => embedding.createEmbedding(query).then((value) => [...value]),
					createEmbeddings: (contents) => embedding.createEmbeddings(contents),
				},
				scanner: () => scanKnowledgeSources({ repositoryRoot, sourceRoot }),
				profileVersion: "markdown-structure-v2",
				embeddingModel: config.embeddingModel,
			}),
		/** EV-3：评估运行仓储复用主库连接（低频管理写入，pooled 连接即可）。 */
		createEvaluation: () => {
			const repository = createEvaluationRunsRepository({
				executor: {
					execute: (statement, parameters) =>
						sql.unsafe(statement, [...(parameters ?? [])] as Parameters<typeof sql.unsafe>[1]),
				},
			});
			return {
				evaluationRuns: (options: { limit: number; cursor?: string }) => repository.listEvaluationRuns(options),
				evaluationRun: (id: string) => repository.getEvaluationRunById(id),
			};
		},
		createReranker: () => {
			const activeProvider = getActiveRagLlmConfig();
			if (!config.openaiApiKey.trim()) throw new Error("RAG reranker provider is not configured");
			const primaryModel = config.rerankerModel.trim() || activeProvider.model;
			const common = {
				provider: config.rerankerProvider.trim() || "auto",
				version: config.rerankerVersion,
				candidateLimit: config.rerankerCandidateLimit,
				maxInputTokens: config.rerankerMaxInputTokens,
				timeoutMs: config.rerankerTimeoutMs,
				maxCostUsd: config.rerankerMaxCostUsd,
				maxRetries: config.rerankerMaxRetries,
				costPer1kTokens: config.rerankerCostPer1kTokens,
			};
			const makeClient = (model: string) =>
				createAiSdkRerankerClient({
					apiKey: config.openaiApiKey,
					baseUrl: activeProvider.baseUrl,
					model,
				});
			const primary = createLlmReranker({ ...common, client: makeClient(primaryModel), model: primaryModel });
			const fallbackModel = config.rerankerFallbackModel.trim();
			if (!fallbackModel) return primary;
			const fallback = createLlmReranker({ ...common, client: makeClient(fallbackModel), model: fallbackModel });
			/** 主模型 failed 时降级到备模型；skipped/failed-noop 的语义由最终 provider 决定。 */
			return {
				rerank: async (input) => {
					const result = await primary.rerank(input);
					if (result.status !== "failed") return result;
					const backup = await fallback.rerank(input);
					if (backup.status === "failed") return backup;
					return {
						...backup,
						failureReason: `primary(${primaryModel}) failed: ${result.failureReason ?? "unknown"}`,
					};
				},
			};
		},
	};
	const runtime = await createRagRuntimeContext(config, factories);
	return { ...runtime, close: () => sql.end({ timeout: 5 }) };
}
