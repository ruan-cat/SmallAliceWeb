import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";
import { normalizeOpenAIBaseUrl } from "../services/openai-chat";
import type { LlmRerankerClient } from "./types";

/** 基于 AI SDK 的 OpenAI 兼容 reranker 客户端；只负责文本补全，预算/重试/缓存由上层 reranker 处理。 */
export function createAiSdkRerankerClient(options: {
	apiKey: string;
	baseUrl: string;
	model: string;
}): LlmRerankerClient {
	const provider = createOpenAI({
		apiKey: options.apiKey,
		baseURL: normalizeOpenAIBaseUrl(options.baseUrl),
	});
	const model = provider.chat(options.model);

	return {
		async complete({ prompt, maxTokens, signal }) {
			const result = await generateText({
				model,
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
