import { describe, expect, test } from "vitest";
import { createLlmReranker } from "../server/reranker/llm-reranker";
import { createNoopReranker } from "../server/reranker/noop-reranker";
import type { RerankerCandidate } from "../server/reranker/types";

function candidate(id: string, content = id): RerankerCandidate {
	return {
		id,
		content,
		score: 1,
		sourcePath: "docs/docx/guide.md",
		headingPath: ["指南"],
		headingIndex: 0,
		headingAnchor: "rag-heading-guide",
		chunkIndex: Number(id.replace(/\D/g, "")) || 0,
		imageUrls: [],
	};
}

const candidates = [candidate("a", "第一候选"), candidate("b", "第二候选"), candidate("c", "第三候选")];

describe("RAG reranker provider", () => {
	test("Noop 原样保留 RRF 顺序并标记 skipped", async () => {
		const result = await createNoopReranker().rerank({
			query: "q",
			candidates,
		});

		expect(result).toMatchObject({
			status: "skipped",
			provider: "noop",
			model: undefined,
		});
		expect(result.items).toEqual(candidates);
	});

	test("LLM 成功时按打分重排，未打分的候选按原顺序补回不丢失", async () => {
		const reranker = createLlmReranker({
			client: {
				complete: async () => ({
					text: JSON.stringify({
						rankedIds: [
							{ id: "c", score: 0.9 },
							{ id: "a", score: 0.7 },
						],
					}),
				}),
			},
			provider: "test-provider",
			model: "test-model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 100,
		});

		const result = await reranker.rerank({ query: "q", candidates });

		expect(result).toMatchObject({
			status: "applied",
			provider: "test-provider",
			model: "test-model",
			version: "v1",
		});
		expect(result.items.map((item) => item.id)).toEqual(["c", "a", "b"]);
		expect(result.items[0]).toMatchObject({ content: "第三候选", score: 0.9 });
	});

	test("候选数超限时截断到上限重排，尾部候选补回，不丢弃", async () => {
		const reranker = createLlmReranker({
			client: {
				complete: async () => ({
					text: JSON.stringify({ rankedIds: [{ id: "b", score: 0.9 }] }),
				}),
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 2,
			maxInputTokens: 1000,
			timeoutMs: 100,
		});
		const result = await reranker.rerank({ query: "q", candidates });
		expect(result.status).toBe("applied");
		expect(result.items.map((item) => item.id)).toEqual(["b", "a", "c"]);
	});

	test("token 预算超限时跳过，不调用 LLM", async () => {
		let calls = 0;
		const lowBudget = createLlmReranker({
			client: {
				complete: async () => {
					calls += 1;
					return { text: "{}" };
				},
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1,
			timeoutMs: 100,
		});
		expect(await lowBudget.rerank({ query: "q", candidates })).toMatchObject({
			status: "skipped",
			failureReason: "token-budget",
		});
		expect(calls).toBe(0);
	});

	test("超时、解析失败和未知 ID 均 failed 并回退 Noop", async () => {
		const timeout = createLlmReranker({
			client: { complete: () => new Promise(() => undefined) },
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 5,
		});
		await expect(timeout.rerank({ query: "q", candidates })).resolves.toMatchObject({
			status: "failed",
			failureReason: "timeout",
			items: candidates,
		});

		const malformed = createLlmReranker({
			client: { complete: async () => ({ text: "not-json" }) },
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 100,
		});
		await expect(malformed.rerank({ query: "q", candidates })).resolves.toMatchObject({
			status: "failed",
			failureReason: "invalid-json",
			items: candidates,
		});

		const unknown = createLlmReranker({
			client: {
				complete: async () => ({
					text: JSON.stringify({ rankedIds: [{ id: "unknown", score: 1 }] }),
				}),
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 100,
		});
		await expect(unknown.rerank({ query: "q", candidates })).resolves.toMatchObject({
			status: "failed",
			failureReason: "unknown-id",
			items: candidates,
		});
	});

	test("3.5 failed 结果直接回退输入 RRF 顺序，不伪造任何 id", async () => {
		const reranker = createLlmReranker({
			client: {
				complete: async () => ({
					text: JSON.stringify({
						rankedIds: [
							{ id: "c", score: 0.9 },
							{ id: "fabricated-id", score: 1 },
						],
					}),
				}),
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 100,
		});
		const result = await reranker.rerank({ query: "q", candidates });
		expect(result.status).toBe("failed");
		expect(result.fallback).toBe("noop");
		expect(result.items).toEqual(candidates);
		expect(result.items.map((item) => item.id)).toEqual(["a", "b", "c"]);
		expect(result.items.some((item) => item.id === "fabricated-id")).toBe(false);
	});

	test("相同 query/candidate/model/version 命中缓存，不重复调用客户端", async () => {
		let calls = 0;
		const reranker = createLlmReranker({
			client: {
				complete: async () => {
					calls += 1;
					return {
						text: JSON.stringify({ rankedIds: [{ id: "b", score: 1 }] }),
						usage: { totalTokens: 12 },
					};
				},
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 100,
		});

		const first = await reranker.rerank({ query: "q", candidates });
		const second = await reranker.rerank({ query: "q", candidates });
		expect(calls).toBe(1);
		expect(second).toEqual(first);
		expect(first.tokenCount).toBe(12);
	});

	test("兼容 markdown 代码围栏与百分制分数归一化", async () => {
		const reranker = createLlmReranker({
			client: {
				complete: async () => ({
					text: '```json\n{"rankedIds":[{"id":"b","score":88},{"id":"a","score":20}]}\n```',
				}),
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 100,
		});
		const result = await reranker.rerank({ query: "q", candidates });
		expect(result.status).toBe("applied");
		expect(result.items.map((item) => item.id)).toEqual(["b", "a", "c"]);
		expect(result.items[0].score).toBeCloseTo(0.88);
	});

	test("空输出与纯文本视为 invalid-json 并回退", async () => {
		for (const text of ["", "  ", "not-json"]) {
			const reranker = createLlmReranker({
				client: { complete: async () => ({ text }) },
				provider: "test",
				model: "model",
				version: "v1",
				candidateLimit: 3,
				maxInputTokens: 1000,
				timeoutMs: 100,
			});
			await expect(reranker.rerank({ query: "q", candidates })).resolves.toMatchObject({
				status: "failed",
				failureReason: "invalid-json",
				items: candidates,
			});
		}
	});

	test("maxOutputTokens 与输入预算分离，成本超限时跳过", async () => {
		let seenMaxTokens = 0;
		const reranker = createLlmReranker({
			client: {
				complete: async ({ maxTokens }) => {
					seenMaxTokens = maxTokens;
					return { text: JSON.stringify({ rankedIds: [{ id: "a", score: 1 }] }) };
				},
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			maxOutputTokens: 256,
			timeoutMs: 100,
		});
		await reranker.rerank({ query: "q", candidates });
		expect(seenMaxTokens).toBe(256);

		let costCalls = 0;
		const costly = createLlmReranker({
			client: {
				complete: async () => {
					costCalls += 1;
					return { text: "{}" };
				},
			},
			provider: "test",
			model: "model",
			version: "v1",
			candidateLimit: 3,
			maxInputTokens: 1000,
			timeoutMs: 100,
			maxCostUsd: 0.0001,
			costPer1kTokens: 1,
		});
		await expect(costly.rerank({ query: "q", candidates })).resolves.toMatchObject({
			status: "skipped",
			failureReason: "cost-budget",
		});
		expect(costCalls).toBe(0);
	});
});
