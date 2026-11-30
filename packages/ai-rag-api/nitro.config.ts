import { defineConfig } from "nitro";
import type { RagNitroConfig } from "./src/runtime-config";

const runtimeConfig = {
	databaseUrl: "",
	syncDatabaseUrl: "",
	embeddingModel: "",
	rerankerMode: "noop",
	rerankerProvider: "",
	rerankerModel: "",
	rerankerVersion: "",
	rerankerCandidateLimit: 10,
	rerankerMaxInputTokens: 2000,
	rerankerTimeoutMs: 10000,
	rerankerMaxCostUsd: 0,
	rerankerFallbackModel: "",
	rerankerMaxRetries: 1,
	rerankerCostPer1kTokens: 0,
	chatTopK: 5,
	scoreThreshold: undefined,
	cloudflareAccountId: "",
	cloudflareApiToken: "",
	openaiApiKey: "",
	anthropicApiKey: "",
	knowledgeSyncToken: "",
	cronSecret: "",
	knowledgeSourceRoot: "",
	repositoryRoot: "",
	public: {
		apiBase: "/v1",
	},
} satisfies RagNitroConfig["runtimeConfig"];

/**
 * Nitro v3 的唯一配置入口。
 * 本地 `nitro dev` 会自行读取本目录的 `.env` 与 `.env.local`，再覆盖下面的 runtimeConfig。
 * 本仓库这份 `.env.local` 与仓库根是同一份文件。生产由 Worker 的 NITRO_* 注入。
 */
export default defineConfig({
	compatibilityDate: "2024-09-19",
	serverDir: "server",
	imports: false,
	runtimeConfig,
	rolldownConfig: {
		output: {
			inlineDynamicImports: true,
		},
	},
	routeRules: {
		"/v1/**": {
			cors: true,
		},
	},
	/**
	 * 已退役，仅作参考，不要再依赖。
	 *
	 * 2026-11-11 起生产在 Cloudflare Workers，Vercel 项目
	 * `smallalice-docs-ai-nitro-api` 已删除。这个开关只对已不存在的
	 * Vercel Node Function 生效，Workers 上的停止生成不读它。
	 * 留在这里是为了对照旧的取消传播路径：浏览器停止后，Vercel 才会把
	 * 断开传到 Nitro，再连到上游 Anthropic 请求。
	 * @see https://vercel.com/docs/functions/configuring-functions#supports-cancellation
	 */
	vercel: {
		functions: {
			supportsCancellation: true,
		},
	},
	cloudflare: {
		wrangler: {
			name: "small-alice-web-api",
			vars: {
				NITRO_DATABASE_DRIVER: "neon",
				/**
				 * 2026-11-30 全量开启 LLM reranker（U2 严格验收通过后）。
				 * 仅非敏感开关值；API key / 连接串等敏感值仍只走 Worker secrets。
				 * 回滚：把 NITRO_RERANKER 改回 "noop" 再走一遍 dev→main 部署即可。
				 */
				NITRO_RERANKER: "llm",
				NITRO_RERANKER_PROVIDER: "auto",
				NITRO_RERANKER_MODEL: "auto/minimax-m3",
				NITRO_RERANKER_VERSION: "v1",
				NITRO_RERANKER_FALLBACK_MODEL: "auto/glm-5",
				NITRO_RERANKER_CANDIDATE_LIMIT: 10,
				NITRO_RERANKER_MAX_INPUT_TOKENS: 2000,
				NITRO_RERANKER_TIMEOUT_MS: 10000,
				NITRO_RERANKER_MAX_RETRIES: 1,
				NITRO_RERANKER_MAX_COST_USD: 0,
				NITRO_RERANKER_COST_PER_1K_TOKENS: 0,
			},
		},
	},
});
