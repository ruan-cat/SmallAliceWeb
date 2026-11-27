import { normalizeOpenAIBaseUrl } from "./openai-chat";
import { ragLlmConfig } from "../../src/llm-config";

/** 前端模型菜单条目。id 与上游模型名相同，便于选中后原样发回。 */
export type PublicChatModel = {
	id: string;
	label: string;
	model: string;
};

const MODEL_ID = /^[A-Za-z0-9_./:-]{1,200}$/;

/** 本地进程环境与 Worker 请求期 `__env__` 里的 OpenAI 钥匙。Worker 的值优先。 */
function readOpenAiApiKey(): string {
	const workerEnv = (globalThis as { __env__?: Record<string, unknown> }).__env__;
	const workerKey = workerEnv?.NITRO_OPENAI_API_KEY;
	const raw = typeof workerKey === "string" && workerKey.trim() ? workerKey : process.env.NITRO_OPENAI_API_KEY;
	return raw?.trim() ?? "";
}

/** 上游目录不可用时，退回注册表里的默认超级组。 */
export function registryChatModels(): PublicChatModel[] {
	return Object.entries(ragLlmConfig.providers).map(([id, config]) => ({
		id,
		label: config.label,
		model: config.model,
	}));
}

/**
 * 向喜鹊公网 base URL 的 /v1/models 取当前钥匙可见的模型。
 * 钥匙只留在服务端。失败时退回注册表，避免菜单空白。
 */
export async function listMagpieChatModels(
	apiKey = readOpenAiApiKey(),
	fetchImpl: typeof fetch = fetch,
): Promise<PublicChatModel[]> {
	if (!apiKey) return registryChatModels();
	const baseUrl = normalizeOpenAIBaseUrl(ragLlmConfig.providers.openai.baseUrl);
	try {
		const response = await fetchImpl(`${baseUrl}/models`, {
			headers: { Authorization: `Bearer ${apiKey}` },
		});
		if (!response.ok) return registryChatModels();
		const body = (await response.json()) as { data?: Array<{ id?: unknown }> };
		const models = (body.data ?? [])
			.map((item) => (typeof item?.id === "string" ? item.id.trim() : ""))
			.filter((id) => MODEL_ID.test(id))
			.map((id) => ({ id, label: id, model: id }));
		return models.length > 0 ? models : registryChatModels();
	} catch {
		return registryChatModels();
	}
}
