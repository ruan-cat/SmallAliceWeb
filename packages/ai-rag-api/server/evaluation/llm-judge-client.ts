import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";
import { normalizeOpenAIBaseUrl } from "../services/openai-chat";

/**
 * 答案级评估使用的文本裁判客户端契约。
 *
 * 只暴露单次补全能力与模型标识，评分口径、失败重试与预算控制全部留在评估层；
 * `model` 为可选字段，便于注入无需区分模型的测试替身。
 */
export type JudgeClient = {
	model?: string;
	judge: (input: { system: string; prompt: string; maxTokens?: number; signal?: AbortSignal }) => Promise<{
		text: string;
		usage?: { totalTokens?: number };
	}>;
};

/**
 * 基于 AI SDK 的 OpenAI 兼容 LLM judge 客户端。
 *
 * 与 reranker 客户端同构：只负责把一次评分请求交给 chat 模型并回传文本与 token 统计，
 * 不缓存、不重试、不伪造任何结果。
 */
export function createLlmJudgeClient(options: { apiKey: string; baseUrl: string; model: string }): JudgeClient {
	const provider = createOpenAI({
		apiKey: options.apiKey,
		baseURL: normalizeOpenAIBaseUrl(options.baseUrl),
	});
	const model = provider.chat(options.model);

	return {
		model: options.model,
		async judge({ system, prompt, maxTokens, signal }) {
			const result = await generateText({
				model,
				system,
				prompt,
				maxTokens,
				abortSignal: signal,
			});
			return {
				text: result.text,
				usage: { totalTokens: result.usage?.totalTokens },
			};
		},
	};
}
