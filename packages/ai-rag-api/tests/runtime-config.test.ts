import { describe, expect, test } from "vitest";
import nitroConfig from "../nitro.config";
import { envFieldMap } from "../server/plugins/rag";
import { resolveRagRuntimeConfig } from "../server/runtime/rag-runtime";

describe("RAG API runtime configuration", () => {
	test("uses Nitro v3 configuration with private RAG settings", () => {
		expect(nitroConfig.compatibilityDate).toBe("2024-09-19");
		expect(nitroConfig.serverDir).toBe("server");
		expect(nitroConfig.imports).toBe(false);
		expect(nitroConfig.runtimeConfig).toMatchObject({
			databaseUrl: "",
			syncDatabaseUrl: "",
			embeddingModel: "",
			rerankerMode: "noop",
			rerankerCandidateLimit: 10,
			rerankerMaxInputTokens: 2000,
			rerankerTimeoutMs: 10000,
			rerankerMaxRetries: 1,
			rerankerCostPer1kTokens: 0,
			chatTopK: 5,
			scoreThreshold: undefined,
			cloudflareAccountId: "",
			cloudflareApiToken: "",
			openaiApiKey: "",
			anthropicApiKey: "",
			public: { apiBase: "/v1" },
		});
		expect(nitroConfig.rolldownConfig).toMatchObject({
			output: { inlineDynamicImports: true },
		});
		expect(nitroConfig.routeRules).toMatchObject({ "/v1/**": { cors: true } });
		expect(nitroConfig.vercel).toMatchObject({
			functions: { supportsCancellation: true },
		});
	});

	test("does not embed a connection string or credential in the configuration", () => {
		const serializedConfig = JSON.stringify(nitroConfig);

		expect(serializedConfig).not.toMatch(/postgres(?:ql)?:\/\//i);
		expect(serializedConfig).not.toMatch(/sk-[a-z0-9]/i);
	});

	test("U1 缺省 = 旧行为：top_k=5、threshold 关闭", () => {
		const resolved = resolveRagRuntimeConfig({});
		expect(resolved.chatTopK).toBe(5);
		expect(resolved.scoreThreshold).toBeUndefined();
	});

	test("U1 配置经 NITRO_* 抬升后生效，阈值越界视为关闭", () => {
		const resolved = resolveRagRuntimeConfig({ chatTopK: "10", scoreThreshold: "0.6" });
		expect(resolved.chatTopK).toBe(10);
		expect(resolved.scoreThreshold).toBe(0.6);
		expect(resolveRagRuntimeConfig({ scoreThreshold: "1.5" }).scoreThreshold).toBeUndefined();
		expect(resolveRagRuntimeConfig({ chatTopK: "100" }).chatTopK).toBe(20);
	});

	test("3.2 reranker 环境变量映射到 Worker 可读字段，模式变量名为 NITRO_RERANKER", () => {
		expect(envFieldMap).toMatchObject({
			rerankerMode: "NITRO_RERANKER",
			rerankerProvider: "NITRO_RERANKER_PROVIDER",
			rerankerModel: "NITRO_RERANKER_MODEL",
			rerankerVersion: "NITRO_RERANKER_VERSION",
			rerankerCandidateLimit: "NITRO_RERANKER_CANDIDATE_LIMIT",
			rerankerMaxInputTokens: "NITRO_RERANKER_MAX_INPUT_TOKENS",
			rerankerTimeoutMs: "NITRO_RERANKER_TIMEOUT_MS",
			rerankerMaxCostUsd: "NITRO_RERANKER_MAX_COST_USD",
			rerankerFallbackModel: "NITRO_RERANKER_FALLBACK_MODEL",
			rerankerMaxRetries: "NITRO_RERANKER_MAX_RETRIES",
			rerankerCostPer1kTokens: "NITRO_RERANKER_COST_PER_1K_TOKENS",
		});
		expect(Object.values(envFieldMap)).not.toContain("NITRO_RERANKER_MODE");
	});

	test("3.2 default noop 与 disabled 行为一致，显式 llm 配置被解析保留", () => {
		expect(nitroConfig.runtimeConfig.rerankerMode).toBe("noop");
		expect(resolveRagRuntimeConfig({ rerankerMode: "noop" }).rerankerMode).toBe("noop");
		expect(resolveRagRuntimeConfig({ rerankerMode: "invalid" }).rerankerMode).toBe("disabled");

		const resolved = resolveRagRuntimeConfig({
			rerankerMode: "llm",
			rerankerProvider: "fake",
			rerankerModel: "model",
			rerankerVersion: "v1",
			rerankerCandidateLimit: "60",
			rerankerMaxInputTokens: "2000",
			rerankerTimeoutMs: "800",
			rerankerMaxCostUsd: "0.1",
		});
		expect(resolved).toMatchObject({
			rerankerMode: "llm",
			rerankerProvider: "fake",
			rerankerModel: "model",
			rerankerVersion: "v1",
			rerankerCandidateLimit: 60,
			rerankerMaxInputTokens: 2000,
			rerankerTimeoutMs: 800,
			rerankerMaxCostUsd: 0.1,
		});
	});

	test("reranker 备用模型与门禁字段解析，非法值回退默认", () => {
		const resolved = resolveRagRuntimeConfig({
			rerankerFallbackModel: "auto/glm-5",
			rerankerMaxRetries: "2",
			rerankerCostPer1kTokens: "0.002",
		});
		expect(resolved.rerankerFallbackModel).toBe("auto/glm-5");
		expect(resolved.rerankerMaxRetries).toBe(2);
		expect(resolved.rerankerCostPer1kTokens).toBe(0.002);
		expect(resolveRagRuntimeConfig({ rerankerMaxRetries: "-1" }).rerankerMaxRetries).toBe(1);
		expect(resolveRagRuntimeConfig({}).rerankerCandidateLimit).toBe(10);
		expect(resolveRagRuntimeConfig({}).rerankerTimeoutMs).toBe(10000);
	});
});
