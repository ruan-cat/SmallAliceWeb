import {
	getActiveRagLlmConfig,
	ragLlmConfig,
	type RagLlmProviderConfig,
	type RagLlmProviderId,
} from "../../src/llm-config";
import type { RagNitroConfig } from "../../src/runtime-config";
import type { ChatDependencies, ChatSource, ChatStreamRequest } from "../contracts/chat";
import { createNoopReranker } from "../reranker/noop-reranker";
import type { RerankerProvider } from "../reranker/types";
import { hybridSearch, type HybridSearchItem } from "../search/hybrid-search";

/** 允许 runtime assembly 接收已解析的 Nitro 私有配置，不读取裸环境变量。 */
export type RagRuntimeConfig = Readonly<RagNitroConfig["runtimeConfig"]> & {
	public: Readonly<RagNitroConfig["runtimeConfig"]["public"]>;
};

/** 数据库检索 provider；连接由调用方通过 factory 创建并注入。 */
export type RagDatabaseProvider = {
	lexicalSearch: (query: string, limit: number) => Promise<HybridSearchItem[]>;
	vectorSearch: (embedding: readonly number[], limit: number) => Promise<HybridSearchItem[]>;
};

/** embedding provider；模型连接由调用方通过 factory 创建并注入。 */
export type RagEmbeddingProvider = {
	createEmbedding: (query: string) => Promise<number[]>;
};

/** 聊天模型 provider；真实模型客户端不在本模块 import 时创建。 */
export type RagModelProvider = {
	stream: ChatDependencies["stream"];
};

/** 知识同步 provider；事务和持久化实现由调用方通过 factory 注入。 */
export type RagSyncProvider = {
	sync: (input: { dryRun: boolean }) => Promise<unknown>;
	syncRuns: (options: { limit: number }) => Promise<unknown[]>;
};

/** 评估运行 provider（EV-3）；仓储实现由调用方通过 factory 注入，缺省时评估路由返回 503。 */
export type RagEvaluationProvider = {
	evaluationRuns: (options: { limit: number; cursor?: string }) => Promise<unknown[]>;
	evaluationRun: (id: string) => Promise<unknown>;
};

type RagSyncFactoryInput = {
	database: RagDatabaseProvider;
	config: RagRuntimeConfig;
};

/** 所有外部 provider 都必须通过显式 factory 注入。 */
export type RagRuntimeProviderFactories = {
	createDatabase: (input: { databaseUrl: string }) => RagDatabaseProvider | Promise<RagDatabaseProvider>;
	createEmbedding: (input: { model: string }) => RagEmbeddingProvider | Promise<RagEmbeddingProvider>;
	createModel: (input: {
		apiKey: string;
		provider: RagLlmProviderConfig & { id: "openai" | "anthropic" };
	}) => RagModelProvider | Promise<RagModelProvider>;
	createSync: (input: RagSyncFactoryInput) => RagSyncProvider | Promise<RagSyncProvider>;
	createEvaluation?: (input: RagSyncFactoryInput) => RagEvaluationProvider | Promise<RagEvaluationProvider>;
	createReranker?: (input: { config: RagRuntimeConfig }) => RerankerProvider | Promise<RerankerProvider>;
};

/** 同步路由需要的公开配置视图，不暴露数据库 URL、API key 或模型名。 */
export type RagRuntimeConfigView = Readonly<{
	apiBase: string;
	syncToken?: string;
	cronSecret?: string;
}>;

/** 可挂载到 event.context.rag 的完整能力集合。 */
export type RagRuntimeContext = Readonly<{
	retrieve: ((message: string, options: { limit?: number; scoreThreshold?: number }) => Promise<ChatSource[]>) & {
		defaultScoreThreshold?: number;
	};
	search: (
		query: string,
		options: {
			limit: number;
			k: number;
			candidateLimit?: number;
			finalLimit?: number;
			scoreThreshold?: number;
		},
	) => Promise<HybridSearchItem[]>;
	stream: ChatDependencies["stream"];
	sync: RagSyncProvider["sync"];
	syncRuns: RagSyncProvider["syncRuns"];
	/** EV-3：评估运行只读两枚接口的数据源；未装配 createEvaluation 时缺省（路由 503）。 */
	evaluationRuns?: RagEvaluationProvider["evaluationRuns"];
	evaluationRun?: RagEvaluationProvider["evaluationRun"];
	config: RagRuntimeConfigView;
}>;

export type RagRuntimeRequirement = "database" | "embedding" | "model";

/** 表示配置不完整，调用方应保持 event.context.rag 未装配以触发 503。 */
export class RagRuntimeNotConfiguredError extends Error {
	readonly code = "RAG_NOT_CONFIGURED" as const;
	readonly status = 503 as const;

	constructor(public readonly missing: readonly RagRuntimeRequirement[]) {
		super("RAG 运行时缺少必需配置：" + missing.join("、"));
		this.name = "RagRuntimeNotConfiguredError";
	}
}

/** 表示 provider factory 初始化失败，禁止被误报为成功响应。 */
export class RagRuntimeProviderError extends Error {
	readonly code = "RAG_PROVIDER_INIT_FAILED" as const;
	readonly status = 500 as const;

	constructor(
		public readonly provider: keyof RagRuntimeProviderFactories,
		cause: unknown,
	) {
		super("RAG provider 初始化失败：" + provider);
		this.cause = cause;
		this.name = "RagRuntimeProviderError";
	}

	readonly cause: unknown;
}

/**
 * 表示请求选择了注册表存在但当前未配置凭据的 provider。
 *
 * MS-2 引入：装配层在注册表存在该 provider 但缺少 apiKey 时不构造 adapter，
 * 请求选择该 provider 时由装配层抛出本错误；handleChatRequest 捕获后返回
 * 500 与可识别的 message（spec Requirement 8 / plan 16.4）。
 *
 * 不静默回退到其他 provider（plan 16.8 Q3 拍板）。
 */
export class RagProviderNotConfiguredError extends Error {
	readonly code = "RAG_PROVIDER_NOT_CONFIGURED" as const;
	readonly status = 500 as const;
	readonly provider: RagLlmProviderId;

	constructor(provider: RagLlmProviderId) {
		super(`RAG provider ${provider} not configured`);
		this.provider = provider;
		this.name = "RagProviderNotConfiguredError";
	}
}

function requiredConfigMissing(config: RagRuntimeConfig): RagRuntimeRequirement[] {
	const missing: RagRuntimeRequirement[] = [];
	if (!config.databaseUrl.trim()) missing.push("database");
	if (!config.embeddingModel.trim()) missing.push("embedding");
	const activeProvider = getActiveRagLlmConfig();
	const activeApiKey = config[`${activeProvider.id}ApiKey`];
	if (!activeApiKey?.trim()) missing.push("model");
	return missing;
}

/**
 * MS-2：基于注册表 + 凭据可用性，逐 provider 调用工厂构造 adapter。
 *
 * - 仅当对应 apiKey 存在时才构造（避免在 init 阶段就为未配置 provider 抛 503）
 * - activeProvider 缺 key 的判定仍交给 requiredConfigMissing 在调用前完成
 * - 未构造的 provider 在请求层表现为 RagProviderNotConfiguredError（500）
 */
async function buildModelAdapters(
	config: RagRuntimeConfig,
	factories: RagRuntimeProviderFactories,
): Promise<Partial<Record<RagLlmProviderId, RagModelProvider>>> {
	const adapters: Partial<Record<RagLlmProviderId, RagModelProvider>> = {};
	for (const id of Object.keys(ragLlmConfig.providers) as RagLlmProviderId[]) {
		const apiKey = config[`${id}ApiKey`];
		if (!apiKey?.trim()) continue;
		const providerConfig = ragLlmConfig.providers[id as keyof typeof ragLlmConfig.providers];
		adapters[id] = assertProviderFunction(
			await initializeProvider("createModel", () =>
				factories.createModel({
					apiKey,
					provider: { id, ...providerConfig },
				}),
			),
			"createModel",
			["stream"],
		);
	}
	return adapters;
}

function assertProviderFunction<T extends object>(
	provider: T,
	providerName: keyof RagRuntimeProviderFactories,
	methods: readonly (keyof T)[],
): T {
	if (!provider || typeof provider !== "object") {
		throw new RagRuntimeProviderError(providerName, new TypeError("factory 未返回 provider 对象"));
	}
	for (const method of methods) {
		if (typeof provider[method] !== "function") {
			throw new RagRuntimeProviderError(providerName, new TypeError("provider 缺少 " + String(method) + " 方法"));
		}
	}
	return provider;
}

async function initializeProvider<T>(
	providerName: keyof RagRuntimeProviderFactories,
	factory: () => T | Promise<T>,
): Promise<T> {
	try {
		return await factory();
	} catch (error) {
		if (error instanceof RagRuntimeProviderError) throw error;
		throw new RagRuntimeProviderError(providerName, error);
	}
}

/**
 * 创建可注入到 event.context.rag 的完整运行时能力。
 *
 * 该函数只消费调用方传入的配置和 provider factory：配置缺失时在任何
 * provider 初始化前抛出 503 合同错误，factory 失败时抛出 500 初始化错误，
 * 因而不会返回半成品 context，也不会生成假成功响应。
 */
export async function createRagRuntimeContext(
	config: RagRuntimeConfig,
	factories: RagRuntimeProviderFactories,
): Promise<RagRuntimeContext> {
	const missing = requiredConfigMissing(config);
	if (missing.length > 0) throw new RagRuntimeNotConfiguredError(missing);

	const database = assertProviderFunction(
		await initializeProvider("createDatabase", () => factories.createDatabase({ databaseUrl: config.databaseUrl })),
		"createDatabase",
		["lexicalSearch", "vectorSearch"],
	);
	const embedding = assertProviderFunction(
		await initializeProvider("createEmbedding", () => factories.createEmbedding({ model: config.embeddingModel })),
		"createEmbedding",
		["createEmbedding"],
	);
	const modelAdapters = await buildModelAdapters(config, factories);
	const sync = assertProviderFunction(
		await initializeProvider("createSync", () => factories.createSync({ database, config })),
		"createSync",
		["sync", "syncRuns"],
	);
	const reranker = await initializeReranker(config, factories.createReranker);
	/** EV-3：评估仓储为可选 provider——既有测试与部署未提供 createEvaluation 时保持 503 语义。 */
	const evaluation = factories.createEvaluation
		? await initializeProvider("createEvaluation", () => factories.createEvaluation!({ database, config })).then(
				(provider) => assertProviderFunction(provider, "createEvaluation", ["evaluationRuns", "evaluationRun"]),
			)
		: undefined;

	const search = async (
		query: string,
		options: {
			limit: number;
			k: number;
			candidateLimit?: number;
			finalLimit?: number;
			scoreThreshold?: number;
		},
	) => {
		const finalLimit = options.finalLimit ?? options.limit;
		const candidateLimit = options.candidateLimit ?? Math.max(finalLimit, options.limit);
		const threshold = options.scoreThreshold ?? config.scoreThreshold;
		const candidates = await hybridSearch(
			query,
			{
				createEmbedding: (searchQuery) => embedding.createEmbedding(searchQuery),
				lexicalSearch: (searchQuery, limit) => database.lexicalSearch(searchQuery, limit),
				vectorSearch: (vector, limit) => database.vectorSearch(vector, limit),
			},
			{ candidateLimit, finalLimit: candidateLimit, k: options.k },
		);
		const reranked = await reranker.rerank({ query, candidates });
		/** U1：阈值缺省时完全保持旧行为；开启后过滤低于阈值的命中，全低于阈值时返回空。 */
		if (threshold === undefined) return reranked.items.slice(0, finalLimit);
		return reranked.items.filter((item) => item.score >= threshold).slice(0, finalLimit);
	};

	/** 3.4：仅显式启用真实 LLM reranker 且候选上限为正整数时扩召回；noop/disabled 保持旧行为（候选数=finalLimit）。 */
	const expandedCandidateLimit =
		config.rerankerMode === "llm" &&
		Number.isInteger(config.rerankerCandidateLimit) &&
		(config.rerankerCandidateLimit ?? 0) > 0
			? config.rerankerCandidateLimit
			: undefined;

	const retrieve: RagRuntimeContext["retrieve"] = (message, options) =>
		search(message, {
			limit: options.limit ?? config.chatTopK ?? 5,
			k: 60,
			candidateLimit: expandedCandidateLimit,
			scoreThreshold: options.scoreThreshold,
		});
	/** U1：把生效的 env 阈值挂在 retrieve 函数上，供 chat 合同层判断是否需要显式拒答。 */
	if (config.scoreThreshold !== undefined) retrieve.defaultScoreThreshold = config.scoreThreshold;

	return {
		search,
		retrieve,
		stream: async (request) => {
			// MS-2：按请求 provider 字段选择 adapter；缺省回退 activeProvider；
			// 选中的 provider 若未在当前 runtime 构造（凭据缺失）则抛 RagProviderNotConfiguredError（500）。
			const providerId: RagLlmProviderId = (request.provider ?? ragLlmConfig.activeProvider) as RagLlmProviderId;
			const adapter = modelAdapters[providerId];
			if (!adapter) {
				throw new RagProviderNotConfiguredError(providerId);
			}
			return adapter.stream(request);
		},
		sync: (input) => sync.sync(input),
		syncRuns: (options) => sync.syncRuns(options),
		...(evaluation
			? {
					evaluationRuns: (options: { limit: number; cursor?: string }) => evaluation.evaluationRuns(options),
					evaluationRun: (id: string) => evaluation.evaluationRun(id),
				}
			: {}),
		config: Object.freeze({
			apiBase: config.public.apiBase,
			syncToken: config.knowledgeSyncToken || undefined,
			cronSecret: config.cronSecret || undefined,
		}),
	};
}

async function initializeReranker(
	config: RagRuntimeConfig,
	factory: RagRuntimeProviderFactories["createReranker"],
): Promise<RerankerProvider> {
	const mode = config.rerankerMode ?? "disabled";
	const completeConfig =
		mode === "llm" &&
		Boolean(config.rerankerProvider?.trim()) &&
		Boolean(config.rerankerModel?.trim()) &&
		Boolean(config.rerankerVersion?.trim()) &&
		Number.isInteger(config.rerankerCandidateLimit) &&
		(config.rerankerCandidateLimit ?? 0) > 0 &&
		Number.isInteger(config.rerankerMaxInputTokens) &&
		(config.rerankerMaxInputTokens ?? 0) > 0 &&
		Number.isInteger(config.rerankerTimeoutMs) &&
		(config.rerankerTimeoutMs ?? 0) > 0 &&
		config.rerankerMaxCostUsd !== undefined &&
		config.rerankerMaxCostUsd >= 0;
	if (!completeConfig || !factory) return createNoopReranker(mode === "llm" ? "incomplete-config" : mode);
	return assertProviderFunction(
		await initializeProvider("createReranker", () => factory({ config })),
		"createReranker",
		["rerank"],
	);
}
