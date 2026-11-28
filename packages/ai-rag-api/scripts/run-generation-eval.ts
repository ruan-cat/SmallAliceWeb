import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";
import { getActiveRagLlmConfig } from "../src/llm-config";
import { normalizeOpenAIBaseUrl } from "../server/services/openai-chat";
import { buildSystemPrompt } from "../server/context/prompt-template";
import { assembleChatContext } from "../server/context/sources";
import { parseGoldSetJsonl, type GoldSetRecord } from "../server/evaluation/gold-set";
import { JudgeError, redactSecrets, scoreAnswer, type GenerationMetric } from "../server/evaluation/generation-metrics";
import { createLlmJudgeClient } from "../server/evaluation/llm-judge-client";
import { createQueryVectorCache } from "../server/evaluation/query-vector-cache";
import { computeDatasetVersion } from "../server/evaluation/runs-repository";
import { hybridSearch } from "../server/search/hybrid-search";
import type { EvaluationProviders } from "../server/evaluation/evaluator";
import { buildLocalProvidersFromEnv } from "./run-rag-evaluation";

/** 单题答案级评估结果；judge 失败时 metric 为 null 并附可审计原因。 */
export type GenerationEvalResult = {
	questionId: string;
	question: string;
	answer: string;
	contexts: readonly { content: string; sourcePath: string }[];
	metric: GenerationMetric | null;
	failure?: {
		reason: string;
		message: string;
	};
};

/** 汇总均值与计数；均值只在成功评分的题上计算，0 分母记为 0。 */
export type GenerationEvalSummary = {
	scoredCount: number;
	failedCount: number;
	meanFaithfulness: number;
	meanAnswerRelevancy: number;
	judgeRequestCount: number;
	judgeTokenCount: number;
};

/** 生成侧离线评估报告，与检索指标完全分离，互不覆盖。 */
export type GenerationEvalReport = {
	schemaVersion: 1;
	generatedAt: string;
	config: {
		datasetVersion: string;
		answerModel: string;
		judgeModel: string;
		metricVersion: "v1";
		topK: number;
		reranker: "noop";
	};
	questionCount: number;
	results: GenerationEvalResult[];
	summary: GenerationEvalSummary;
};

export type GenerationEvalRunOptions = {
	goldSetText?: string;
	providers?: EvaluationProviders;
	answerApiKey?: string;
	judgeApiKey?: string;
	now?: () => Date;
};

const goldSetPath = new URL("../data/rag-gold-set.jsonl", import.meta.url);
const cachePath = fileURLToPath(new URL("../data/query-vector-cache.jsonl", import.meta.url));
const siteName = "SmallAliceWeb";
const topK = 5;

/** 仅运行可答题（gold 非空且非 unanswerable），避免对拒答题评分。 */
export function selectAnswerableQuestions(questions: readonly GoldSetRecord[]): GoldSetRecord[] {
	return questions.filter((record) => record.gold.length > 0 && !record.unanswerable);
}

/**
 * 离线生成评估：真实检索 + 现生成答案 + LLM judge 评分。
 *
 * provider 凭证全部从 env 或显式注入读取；报告在写入前统一脱敏；
 * 单题 judge 失败记录原因后继续，不伪造分数、不阻断其余题目。
 */
export async function runGenerationEvaluation(options: GenerationEvalRunOptions = {}): Promise<GenerationEvalReport> {
	const goldSetText = options.goldSetText ?? (await readFile(goldSetPath, "utf8"));
	const questions = selectAnswerableQuestions(parseGoldSetJsonl(goldSetText));
	const providers = options.providers ?? buildLocalProvidersFromEnv();
	const active = getActiveRagLlmConfig();
	const apiKey = options.answerApiKey ?? process.env.NITRO_OPENAI_API_KEY;
	if (!apiKey?.trim()) throw new Error("缺少 NITRO_OPENAI_API_KEY");
	const judgeApiKey = options.judgeApiKey ?? apiKey;
	const judge = createLlmJudgeClient({
		apiKey: judgeApiKey,
		baseUrl: active.baseUrl,
		model: active.model,
	});
	const answerClient = createAnswerClient(apiKey, active.baseUrl, active.model);

	/** 复用 1.6 查询向量缓存，避免重复 embedding 调用；reranker 保持默认 noop。 */
	const cache = createQueryVectorCache({
		filePath: cachePath,
		model: process.env.NITRO_EMBEDDING_MODEL?.trim() || "default-embedding-model",
	});
	const cachedProviders: EvaluationProviders = {
		...providers,
		createEmbedding: cache.wrapCreateEmbedding(providers.createEmbedding),
	};

	const results: GenerationEvalResult[] = [];
	let judgeTokenCount = 0;
	let judgeRequestCount = 0;
	const startedAt = options.now?.() ?? new Date();

	for (const record of questions) {
		const retrieved = await hybridSearch(record.question, cachedProviders, {
			limit: topK,
			candidateLimit: topK,
			finalLimit: topK,
		});
		const contexts = retrieved.map((item) => ({
			content: item.content,
			sourcePath: item.sourcePath,
		}));
		const system = buildSystemPrompt(assembleChatContext(undefined, siteName), contexts);
		const answer = await answerClient(system, record.question);
		let metric: GenerationMetric | null = null;
		let failure: GenerationEvalResult["failure"];
		judgeRequestCount += 1;
		try {
			metric = await scoreAnswer({
				question: record.question,
				answer,
				contexts,
				referenceAnswer: record.referenceAnswer,
				requiredClaims: record.requiredClaims,
				expectedCitationChunkIds: record.expectedCitationChunkIds,
				judge,
			});
			judgeTokenCount += metric.tokenCount ?? 0;
		} catch (error) {
			failure = {
				reason: error instanceof JudgeError ? error.reason : "judge-failed",
				message: redactSecrets(error instanceof Error ? error.message : String(error)).slice(0, 500),
			};
		}
		results.push({
			questionId: record.id,
			question: redactSecrets(record.question),
			answer: redactSecrets(answer),
			contexts: contexts.map((context) => ({
				content: redactSecrets(context.content),
				sourcePath: redactSecrets(context.sourcePath),
			})),
			metric: metric
				? {
						...metric,
						reason: redactSecrets(metric.reason),
					}
				: null,
			failure,
		});
	}

	const scored = results.flatMap((result) => (result.metric ? [result.metric] : []));
	const summary: GenerationEvalSummary = {
		scoredCount: scored.length,
		failedCount: results.length - scored.length,
		meanFaithfulness:
			scored.length === 0 ? 0 : scored.reduce((sum, m) => sum + m.normalizedFaithfulness, 0) / scored.length,
		meanAnswerRelevancy:
			scored.length === 0 ? 0 : scored.reduce((sum, m) => sum + m.normalizedAnswerRelevancy, 0) / scored.length,
		judgeRequestCount,
		judgeTokenCount,
	};

	return {
		schemaVersion: 1,
		generatedAt: startedAt.toISOString(),
		config: {
			datasetVersion: computeDatasetVersion(goldSetText),
			answerModel: active.model,
			judgeModel: active.model,
			metricVersion: "v1",
			topK,
			reranker: "noop",
		},
		questionCount: questions.length,
		results,
		summary,
	};
}

/** 构造最小答案生成器：单轮 system+user 补全，不经过流式与 reranker。 */
function createAnswerClient(
	apiKey: string,
	baseUrl: string,
	model: string,
): (system: string, question: string) => Promise<string> {
	const provider = createOpenAI({
		apiKey,
		baseURL: normalizeOpenAIBaseUrl(baseUrl),
	});
	const chatModel = provider.chat(model);
	return async (system, question) => {
		const result = await generateText({ model: chatModel, system, prompt: question });
		return result.text;
	};
}

/** dry CLI：只打印题量与配置，绝不初始化任何 provider、不读密钥、不发网络请求。 */
async function printDrySummary(): Promise<void> {
	const goldSetText = await readFile(goldSetPath, "utf8");
	const questions = parseGoldSetJsonl(goldSetText);
	const answerable = selectAnswerableQuestions(questions);
	const active = getActiveRagLlmConfig();
	process.stdout.write(
		`${JSON.stringify(
			{
				mode: "dry",
				providerCalls: 0,
				totalQuestions: questions.length,
				answerableQuestions: answerable.length,
				datasetVersion: computeDatasetVersion(goldSetText),
				answerModel: active.model,
				judgeModel: active.model,
				metricVersion: "v1",
			},
			null,
			2,
		)}\n`,
	);
}

async function main(argv: readonly string[]): Promise<void> {
	const dry = argv.includes("--dry");
	if (dry) {
		await printDrySummary();
		return;
	}
	const outputIndex = argv.indexOf("--output");
	const outputPath = outputIndex >= 0 ? argv[outputIndex + 1] : undefined;
	try {
		const report = await runGenerationEvaluation();
		const text = `${JSON.stringify(report, null, 2)}\n`;
		if (outputPath) {
			await mkdir(dirname(outputPath), { recursive: true });
			await writeFile(outputPath, text, "utf8");
		}
		process.stdout.write(text);
		process.stdout.write(
			`\n[generation-eval] 已评分 ${report.summary.scoredCount} 题，失败 ${report.summary.failedCount} 题，judge 请求 ${report.summary.judgeRequestCount} 次，token ${report.summary.judgeTokenCount}\n`,
		);
	} catch (error) {
		process.stderr.write(
			`[generation-eval] 失败：${redactSecrets(error instanceof Error ? error.message : String(error)).slice(0, 500)}\n`,
		);
		process.exitCode = 1;
	}
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	await main(process.argv.slice(2));
}
