import { describe, expect, test } from "vitest";
import {
	JudgeError,
	normalizeScore,
	redactSecrets,
	scoreAnswer,
	type JudgeClient,
} from "../server/evaluation/generation-metrics";

/** 构造返回固定文本的假 judge，不触发任何真实模型调用。 */
function fakeJudge(text: string): JudgeClient {
	return {
		model: "fake-judge-model",
		judge: async () => ({ text, usage: { totalTokens: 42 } }),
	};
}

const validJson = JSON.stringify({
	faithfulness: 3,
	answerRelevancy: 2,
	verdicts: [{ claim: "小爱丽丝与人类区别不大", supportedByContext: true, inAnswer: true }],
	reason: "答案基本由参考资料支撑，但遗漏部分细节。",
});

const baseInput = {
	question: "小爱丽丝是谁？",
	answer: "小爱丽丝与人类区别不大。",
	contexts: [{ content: "小爱丽丝与人类区别不大。", sourcePath: "doc.md" }],
};

describe("生成侧答案级评估", () => {
	test("合法 judge JSON 解析为 0..3 原始分与 0..1 归一化分", async () => {
		const metric = await scoreAnswer({ ...baseInput, judge: fakeJudge(validJson) });
		expect(metric.faithfulness).toBe(3);
		expect(metric.answerRelevancy).toBe(2);
		expect(metric.normalizedFaithfulness).toBe(1);
		expect(metric.normalizedAnswerRelevancy).toBeCloseTo(2 / 3);
		expect(metric.source).toBe("llm-judge");
		expect(metric.model).toBe("fake-judge-model");
		expect(metric.version).toBe("v1");
		expect(metric.tokenCount).toBe(42);
		expect(metric.latencyMs).toBeGreaterThanOrEqual(0);
		expect(metric.verdicts).toHaveLength(1);
	});

	test("非法 JSON 抛出带 reason 的 JudgeError", async () => {
		await expect(scoreAnswer({ ...baseInput, judge: fakeJudge("这不是 JSON") })).rejects.toMatchObject({
			name: "JudgeError",
			reason: "invalid-json",
		});
	});

	test("超出 0..3 的评分抛出 JudgeError 且不伪造分数", async () => {
		const outOfRange = JSON.stringify({
			faithfulness: 5,
			answerRelevancy: 2,
			verdicts: [{ claim: "论断", supportedByContext: true, inAnswer: true }],
			reason: "理由",
		});
		await expect(scoreAnswer({ ...baseInput, judge: fakeJudge(outOfRange) })).rejects.toMatchObject({
			name: "JudgeError",
			reason: "out-of-range-score",
		});
	});

	test("未知字段被拒绝", async () => {
		const withExtra = JSON.stringify({
			...JSON.parse(validJson),
			madeUpScore: 3,
		});
		await expect(scoreAnswer({ ...baseInput, judge: fakeJudge(withExtra) })).rejects.toMatchObject({
			name: "JudgeError",
			reason: "unknown-field",
		});
	});

	test("normalizeScore 只接受 0..3 有限数", () => {
		expect(normalizeScore(0)).toBe(0);
		expect(normalizeScore(3)).toBe(1);
		expect(() => normalizeScore(4)).toThrow(JudgeError);
	});

	test("verdicts[].claim 中的敏感信息同样被剥离", async () => {
		const json = JSON.stringify({
			faithfulness: 3,
			answerRelevancy: 3,
			verdicts: [
				{ claim: "密钥 sk-abcdef123456 与 postgres://u:p@h/db 不得留痕", supportedByContext: true, inAnswer: true },
			],
			reason: "无泄漏。",
		});
		const metric = await scoreAnswer({ ...baseInput, judge: fakeJudge(json) });
		expect(metric.verdicts[0].claim).not.toContain("sk-abcdef123456");
		expect(metric.verdicts[0].claim).not.toContain("postgres://");
		expect(metric.verdicts[0].claim).toContain("[redacted-api-key]");
	});

	test("redactSecrets 剥离数据库连接串、Bearer 令牌和 sk- 密钥", () => {
		const text = "连接 postgres://user:pass@host:5432/db 失败，Bearer abc.token123 与 sk-abcdef123456 均不得留痕";
		const redacted = redactSecrets(text);
		expect(redacted).not.toContain("postgres://");
		expect(redacted).not.toContain("abc.token123");
		expect(redacted).not.toContain("sk-abcdef123456");
		expect(redacted).toContain("[redacted-database-url]");
		expect(redacted).toContain("Bearer [redacted-token]");
		expect(redacted).toContain("[redacted-api-key]");
	});
});
