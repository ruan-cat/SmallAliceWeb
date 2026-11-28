import type { JudgeClient } from "./llm-judge-client";

export type { JudgeClient };

/** 答案级评分结果：0..3 原始分由 LLM judge 给出，0..1 归一化值用于聚合。 */
export type GenerationMetric = {
	faithfulness: number;
	answerRelevancy: number;
	normalizedFaithfulness: number;
	normalizedAnswerRelevancy: number;
	verdicts: readonly JudgeVerdict[];
	reason: string;
	source: "llm-judge";
	model?: string;
	version: "v1";
	tokenCount?: number;
	latencyMs: number;
};

/** judge 对单条论断的判定：是否被上下文支撑、是否出现在答案中。 */
export type JudgeVerdict = {
	claim: string;
	supportedByContext: boolean;
	inAnswer: boolean;
};

/** 评分输入：题目、答案与检索上下文为必需，参考答案/论断/引用为辅助证据。 */
export type ScoreAnswerInput = {
	question: string;
	answer: string;
	contexts: readonly { content: string; sourcePath: string }[];
	referenceAnswer?: string;
	requiredClaims?: readonly string[];
	expectedCitationChunkIds?: readonly string[];
	judge: JudgeClient;
	signal?: AbortSignal;
};

/** judge 失败类别；调用方据此决定跳过并记录原因，绝不退化成满分或零分。 */
export type JudgeErrorReason =
	| "invalid-json"
	| "invalid-shape"
	| "unknown-field"
	| "out-of-range-score"
	| "empty-response";

/** 可识别的 judge 失败：携带机器可读的 reason 与人类可读的脱敏说明。 */
export class JudgeError extends Error {
	readonly reason: JudgeErrorReason;

	constructor(reason: JudgeErrorReason, message: string) {
		super(message);
		this.name = "JudgeError";
		this.reason = reason;
	}
}

const judgeVersion = "v1" as const;

const systemPrompt = [
	"你是严格的 RAG 答案评估裁判。只输出一个 JSON 对象，不要输出解释文字、Markdown 代码块或多余字段。",
	"Faithfulness（忠实度）衡量答案中的论断是否由给定参考资料支撑：3=全部论断都有支撑且无外部臆造；2=大部分论断有支撑，仅有轻微无支撑内容；1=少量论断有支撑但存在明显臆造或矛盾；0=几乎全部论断无支撑或与资料矛盾。",
	"Answer Relevancy（答案相关性）衡量答案是否切题并真正回答了问题：3=完整回答且切题；2=基本回答但有遗漏或轻微偏题；1=仅部分回答或明显偏题；0=未回答或答非所问。",
	"参考答案、必需论断和期望引用只作为辅助证据，不做字面相等比较；仅当答案确实覆盖其语义时才给高分。",
	"verdicts 至少包含一条；每条 claim 为简短中文论断，supportedByContext 表示该论断可由参考资料支撑，inAnswer 表示该论断出现在答案中。",
	'输出格式严格为：{"faithfulness":0|1|2|3,"answerRelevancy":0|1|2|3,"verdicts":[{"claim":"...","supportedByContext":true|false,"inAnswer":true|false}],"reason":"简短中文理由"}',
].join("\n");

/** 把 0..3 的原始分映射为 0..1 聚合分；非有限输入直接拒绝。 */
export function normalizeScore(score: number): number {
	if (!Number.isFinite(score) || score < 0 || score > 3) {
		throw new JudgeError("out-of-range-score", `评分超出 0..3 范围：${score}`);
	}
	return score / 3;
}

/** 脱敏报告文本，剥离数据库连接串、Bearer 令牌和 sk- 密钥。 */
export function redactSecrets(text: string): string {
	return text
		.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted-database-url]")
		.replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted-token]")
		.replace(/sk-[A-Za-z0-9_-]+/g, "[redacted-api-key]");
}

/** 调用 judge 评分单个答案；任何无法解析或越界的输出都抛 JudgeError，由调用方决定跳过。 */
export async function scoreAnswer(input: ScoreAnswerInput): Promise<GenerationMetric> {
	const contextBlock = input.contexts
		.map((context, index) => `[${index + 1}] (${context.sourcePath}) ${context.content}`)
		.join("\n\n");
	const evidenceLines = [
		`参考答案（仅作辅助证据）：${input.referenceAnswer ?? "未提供"}`,
		`必需论断（仅作辅助证据）：${(input.requiredClaims ?? []).join("；") || "未提供"}`,
		`期望引用 chunk ID（仅作辅助证据）：${(input.expectedCitationChunkIds ?? []).join("；") || "未提供"}`,
	];
	const prompt = [
		`题目：${input.question}`,
		`答案：${input.answer}`,
		"参考资料：",
		contextBlock || "（无参考资料）",
		...evidenceLines,
		"请按系统提示输出唯一 JSON 对象。",
	].join("\n");

	const startedAt = Date.now();
	const response = await input.judge.judge({
		system: systemPrompt,
		prompt,
		signal: input.signal,
	});
	const latencyMs = Date.now() - startedAt;
	const parsed = parseJudgeResponse(response.text);
	const faithfulness = normalizeScore(parsed.faithfulness);
	const answerRelevancy = normalizeScore(parsed.answerRelevancy);

	return {
		faithfulness: parsed.faithfulness,
		answerRelevancy: parsed.answerRelevancy,
		normalizedFaithfulness: faithfulness,
		normalizedAnswerRelevancy: answerRelevancy,
		verdicts: parsed.verdicts.map((verdict) => ({
			...verdict,
			claim: redactSecrets(verdict.claim),
		})),
		reason: redactSecrets(parsed.reason),
		source: "llm-judge",
		model: input.judge.model,
		version: judgeVersion,
		tokenCount: response.usage?.totalTokens,
		latencyMs,
	};
}

/** 防御性解析 judge 输出：去代码块、校验对象结构、字段类型、范围与未知字段。 */
function parseJudgeResponse(raw: string): {
	faithfulness: number;
	answerRelevancy: number;
	verdicts: JudgeVerdict[];
	reason: string;
} {
	const text = raw.trim();
	if (!text) throw new JudgeError("empty-response", "judge 返回空文本");
	const jsonText = text
		.replace(/^```(?:json)?\s*/i, "")
		.replace(/\s*```$/, "")
		.trim();
	let value: unknown;
	try {
		value = JSON.parse(jsonText);
	} catch {
		throw new JudgeError("invalid-json", "judge 输出不是合法 JSON");
	}
	if (!isRecord(value)) throw new JudgeError("invalid-shape", "judge 输出必须是 JSON 对象");

	const allowed = new Set(["faithfulness", "answerRelevancy", "verdicts", "reason"]);
	const unknown = Object.keys(value).filter((key) => !allowed.has(key));
	if (unknown.length > 0) throw new JudgeError("unknown-field", `judge 输出含未知字段：${unknown.join(", ")}`);

	const faithfulness = parseScore(value.faithfulness, "faithfulness");
	const answerRelevancy = parseScore(value.answerRelevancy, "answerRelevancy");
	if (!Array.isArray(value.verdicts) || value.verdicts.length === 0)
		throw new JudgeError("invalid-shape", "judge 输出 verdicts 必须是非空数组");
	const verdicts = value.verdicts.map(parseVerdict);
	if (typeof value.reason !== "string" || value.reason.trim().length === 0)
		throw new JudgeError("invalid-shape", "judge 输出 reason 必须是非空字符串");

	return { faithfulness, answerRelevancy, verdicts, reason: value.reason };
}

/** 严格校验 0..3 整数字段，不接受字符串数字、小数或越界值。 */
function parseScore(value: unknown, label: string): number {
	if (typeof value !== "number" || !Number.isInteger(value))
		throw new JudgeError("out-of-range-score", `${label} 必须是 0..3 的整数`);
	if (value < 0 || value > 3) throw new JudgeError("out-of-range-score", `${label} 超出 0..3 范围：${value}`);
	return value;
}

/** 校验单条 verdict 的字段类型，未知字段同样拒绝。 */
function parseVerdict(value: unknown): JudgeVerdict {
	if (!isRecord(value)) throw new JudgeError("invalid-shape", "judge 输出 verdict 必须是对象");
	const unknown = Object.keys(value).filter(
		(key) => key !== "claim" && key !== "supportedByContext" && key !== "inAnswer",
	);
	if (unknown.length > 0) throw new JudgeError("unknown-field", `judge 输出 verdict 含未知字段：${unknown.join(", ")}`);
	if (typeof value.claim !== "string" || value.claim.trim().length === 0)
		throw new JudgeError("invalid-shape", "verdict.claim 必须是非空字符串");
	if (typeof value.supportedByContext !== "boolean" || typeof value.inAnswer !== "boolean")
		throw new JudgeError("invalid-shape", "verdict.supportedByContext / inAnswer 必须是布尔值");
	return {
		claim: value.claim,
		supportedByContext: value.supportedByContext,
		inAnswer: value.inAnswer,
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
