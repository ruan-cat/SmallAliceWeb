/** Nitro runtimeConfig 的私有与公开字段合同。 */
export type RagNitroConfig = {
	compatibilityDate: `${number}-${number}-${number}`;
	/** Nitro 服务端源码根目录（routes/plugins/middleware 等子目录在此之下解析）。 */
	serverDir?: string;
	runtimeConfig: {
		databaseUrl: string;
		syncDatabaseUrl: string;
		embeddingModel: string;
		rerankerMode?: "disabled" | "noop" | "llm";
		rerankerProvider?: string;
		rerankerModel?: string;
		rerankerVersion?: string;
		rerankerCandidateLimit?: number;
		rerankerMaxInputTokens?: number;
		rerankerTimeoutMs?: number;
		rerankerMaxCostUsd?: number;
		/** 主 reranker 失败时降级的备用模型；为空则不降级。 */
		rerankerFallbackModel?: string;
		/** 单次 rerank 的最大重试次数（不含首次）。 */
		rerankerMaxRetries?: number;
		/** 每 1k token 的美元成本；大于 0 时启用成本门禁。 */
		rerankerCostPer1kTokens?: number;
		/** 对话检索条数缺省值；未配置时保持旧行为 top_k=5。 */
		chatTopK?: number;
		/** 检索分数阈值；未配置时关闭阈值过滤。 */
		scoreThreshold?: number;
		cloudflareAccountId?: string;
		cloudflareApiToken?: string;
		openaiApiKey: string;
		anthropicApiKey: string;
		knowledgeSyncToken: string;
		cronSecret: string;
		knowledgeSourceRoot?: string;
		repositoryRoot?: string;
		public: {
			apiBase: string;
		};
	};
};
