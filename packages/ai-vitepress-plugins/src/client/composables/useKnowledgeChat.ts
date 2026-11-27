import { useChat } from "@ai-sdk/vue";
import type { AiChatMessage, AiChatModelOption, AiChatSource, ChatEvent } from "@ruan-cat-drill-doc/ai-vue";
import type { PageContext } from "@ruan-cat-drill-doc/ai-rag-core";
import { computed, ref, watch } from "vue";

type SourceFrame = {
	type: "source";
	data: {
		id: string;
		label: string;
		sourceHref: string;
		snippet?: string;
	};
};

type ActiveRequest = {
	requestId: number;
	knownMessageIds: Set<string>;
	targetAssistantMessageId?: string;
	stopped: boolean;
	completionNotified: boolean;
};

/** MS-3: localStorage 中持久化当前选中的 provider id 的键名。
 *  仅存 UI 偏好，不携带会话语义；恢复时若不在当前列表则回退默认（plan 16.5 验证点）。 */
const PROVIDER_STORAGE_KEY = "ai-chat-provider";

/**
 * 错误处理增强：宿主统一错误模型（spec 2026-11-11 第三节）。
 * 仅在宿主捕获层内部合成，不导出到 ai-vue 的类型文件——UI 只收展示所需子集。
 */
export interface AiChatUiError {
	/** 稳定机器码（见 spec 3.1 错误码表） */
	code: string;
	/** 可读中文，含状态码语境 */
	message: string;
	/** HTTP 状态码（拿到才填，绝不臆造） */
	statusCode?: number;
	/** 原始正文摘要（截断 500 字符） */
	detail?: string;
	scope: "models" | "chat";
}

/** 错误处理增强：原始正文摘要的截断上限（spec 第四节）。 */
const ERROR_DETAIL_MAX_LENGTH = 500;

export type KnowledgeChatOptions = {
	/** 覆盖默认的本地聊天 API，便于文档站或本地集成测试使用。 */
	api?: string;
	/** 覆盖 AI SDK 使用的 fetch，实现本地 HTTP 或运行时代理。 */
	fetch?: typeof globalThis.fetch;
	/** 当前请求自然完成且产生新助手消息时触发一次。 */
	onResponseComplete?: () => void;
	/**
	 * 统一事件回调（FC-3 接入）：首 chunk 延迟触发的 response-metadata 事件经此出口；
	 * 旧消费方忽略即可（plan 14.6「现有 emit 契约不变」）。
	 */
	onChatEvent?: (event: ChatEvent) => void;
	/**
	 * 客户端页面上下文（FC-1 接入）：由宿主采集当前 VitePress 文档页元数据，
	 * 每次 send 时调用 getPageContext 重采最新 pagePath / title / keywords；
	 * 缺失或非法时由后端 pageContextSchema 拦截，前端不重试、不阻断
	 * （spec 11.6 验证层纪律 + plan 14.2「requiredToFetch 降级语义」）。
	 */
	getPageContext?: () => PageContext | undefined;
	/**
	 * MS-3: 注入初始模型列表（默认从 GET /v1.models 拉取）。
	 * 用于测试或宿主自行管理模型来源时跳过网络请求。
	 */
	initialModels?: AiChatModelOption[];
	/**
	 * MS-3: 注入初始选中 provider。优先级高于 localStorage 与列表首项。
	 */
	initialProvider?: string;
};

/** 解析文档站聊天 API，生产环境可通过 VITE_RAG_API_BASE 指向独立 Nitro 域名。 */
export function resolveKnowledgeChatApi(api?: string) {
	if (api?.trim()) return api.trim();
	const base = import.meta.env.VITE_RAG_API_BASE?.trim().replace(/\/+$/, "");
	return base ? `${base}/v1/chat` : "/v1/chat";
}

/** 将 data-stream 中的来源帧缩减为聊天组件可展示的安全字段。 */
function toSource(frame: unknown): AiChatSource | undefined {
	if (!frame || typeof frame !== "object" || !("type" in frame) || frame.type !== "source") return;
	const data = (frame as SourceFrame).data;
	if (!data || typeof data !== "object" || typeof data.id !== "string" || typeof data.sourceHref !== "string") {
		return;
	}

	return {
		id: data.id,
		label: typeof data.label === "string" ? data.label : "参考资料",
		sourceHref: data.sourceHref,
		...(typeof data.snippet === "string" ? { snippet: data.snippet } : {}),
	};
}

/** 展开 AI SDK data 帧可能产生的嵌套数组，统一提取来源。 */
function toSources(frame: unknown): AiChatSource[] {
	if (Array.isArray(frame)) return frame.flatMap(toSources);
	const source = toSource(frame);
	return source ? [source] : [];
}

/** 从原始 AI SDK data stream 捕获来源帧，避免客户端状态更新时序丢失来源。 */
export async function collectSourceFrames(
	stream: ReadableStream<Uint8Array>,
	onSources: (sources: AiChatSource[]) => void,
): Promise<void> {
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	let buffer = "";

	const consumeLine = (line: string) => {
		if (!line.startsWith("2:")) return;
		try {
			const sources = toSources(JSON.parse(line.slice(2)));
			if (sources.length) onSources(sources);
		} catch {}
	};

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		for (const line of lines) consumeLine(line.trimEnd());
	}
	buffer += decoder.decode();
	if (buffer) consumeLine(buffer.trimEnd());
}

/**
 * 为 VitePress 页面提供本地 RAG 聊天 transport、来源帧和可清除错误状态。
 *
 * @param conversationId 会话追溯标识（FC-5）：
 *   - 默认 `"knowledge-chat"` 向后兼容：所有 VitePress 页面共享同一会话分组，
 *     适合无状态的"单轮问答"使用方式
 *   - 宿主可传入页面级 ID 提升回流粒度：示例 `docs/getting-started#s-3f9a`（即
 *     `${pagePath}#${sessionSeed}`），让后端 qa_records 与评估运行能按页面分组
 *   - **仅作追溯分组标识，不携带历史注入语义**：前端不会基于该 ID 注入历史消息；
 *     多轮能力由宿主（sessionStorage / 路由状态）自行管理，本函数不强制实现
 *   - 该 ID 出现在请求体（experimental_prepareRequestBody）、日志（Nitro 终端）
 *     与 ai-vue response-metadata 事件（FC-3），形成完整的回链
 */
export function useKnowledgeChat(conversationId = "knowledge-chat", options: KnowledgeChatOptions = {}) {
	const capturedSources = ref<AiChatSource[]>([]);
	const emit = options.onChatEvent;

	/** MS-3: 模型列表与当前选中 provider（来自 GET /v1.models + localStorage 持久化） */
	const models = ref<AiChatModelOption[]>(options.initialModels ?? []);
	/**
	 * 初始 selectedProvider 解析优先级（仅在传 initialModels 时生效，避免测试污染 localStorage）：
	 * 1. initialProvider（白名单校验：必须 ∈ models）
	 * 2. localStorage 中存储的 provider（白名单校验：必须 ∈ models）
	 * 3. 空串（请求体不携带 provider，由后端回退 activeProvider）
	 *
	 * 未传 initialModels 时，selectedProvider 初始化为空串，等待 loadModels 异步拉取后由
	 * loadModels 内部完成 initialProvider > localStorage > list[0] 的恢复。
	 */
	let initialSelected = "";
	if (options.initialModels) {
		if (options.initialProvider && options.initialModels.some((item) => item.id === options.initialProvider)) {
			initialSelected = options.initialProvider;
		} else if (typeof localStorage !== "undefined") {
			const stored = localStorage.getItem(PROVIDER_STORAGE_KEY);
			if (stored && options.initialModels.some((item) => item.id === stored)) {
				initialSelected = stored;
			}
		}
	}
	const selectedProvider = ref<string>(initialSelected);

	/** 错误处理增强：模型列表加载失败的结构化错误；成功加载后清空（spec 第四节第 3 点）。 */
	const modelsError = ref<AiChatUiError | undefined>();
	/** 目录请求未完成且列表仍可能为空时为真。 */
	const modelsLoading = ref(false);
	/**
	 * 错误处理增强：sourceAwareFetch 拦截到的非 2xx 语境（statusCode + 正文摘要）。
	 * statusCode 的唯一可靠来源——AI SDK 对非 2xx 会吞掉 fetch 层 Error 自建 `Error(body)`（无 statusCode）。
	 */
	const chatHttpError = ref<{ statusCode: number; detail: string } | undefined>();
	/** 错误处理增强：onError 合成的最近一次 chat 错误（供 errorMessage computed 按码表展示）。 */
	const lastChatError = ref<AiChatUiError | undefined>();

	/**
	 * MS-3: 选择当前 provider。校验 id 必须在 models 列表内（白名单语义），
	 * 写入选中态 + localStorage。responding 中切换仅改下一请求的 provider，
	 * 当前流继续完成（plan 16.8 Q1 拍板）。
	 */
	function selectModel(id: string) {
		if (!models.value.some((item) => item.id === id)) return;
		selectedProvider.value = id;
		if (typeof localStorage !== "undefined") {
			localStorage.setItem(PROVIDER_STORAGE_KEY, id);
		}
	}

	/**
	 * MS-3: 客户端挂载后拉取 /v1/models；失败时 modelsError 结构化上报（错误处理增强，不再静默吞掉），
	 * models 保持现状（初始加载失败即为空数组——降级不冒充「无可用模型」业务结论）；
	 * 成功后清空 modelsError 并用 list + localStorage 恢复 selectedProvider。
	 *
	 * - 优先级：initialProvider > localStorage 存储值（仍需在 list 内）> list 首项
	 * - localStorage 脏值（注册表变更后残留 id 不在 list）回退默认，防漂移
	 * - SSR 安全：typeof window 守卫，避免 VitePress 构建时 fetch 报错
	 */
	async function loadModels() {
		if (typeof window === "undefined" || typeof fetch === "undefined") return;
		const fetcher = options.fetch ?? globalThis.fetch;
		const chatApi = resolveKnowledgeChatApi(options.api);
		/**
		 * 跳过自动 loadModels 的条件：调用方显式传 options.api。
		 *
		 * - 测试场景：useKnowledgeChat(..., { api: server.url, ... }) 显式覆盖 URL；
		 *   跳过 fetch 避免污染测试 server 行为。
		 * - 生产场景：useKnowledgeChat(..., {}) 不传 api，composable 内部从
		 *   import.meta.env.VITE_RAG_API_BASE 派生 → 必须发起 fetch /v1/models。
		 *
		 * 早期版本曾用「绝对 URL 跳过」，但 VITE_RAG_API_BASE=http://localhost:3000 派生的
		 * chatApi 也是绝对 URL，会被错误跳过导致 /v1/models 永远不发起（MS-4 浏览器实测暴露）。
		 */
		if (options.api !== undefined) return;
		const modelsUrl = chatApi.replace(/\/chat$/, "/models");
		modelsLoading.value = true;
		let response: Response;
		try {
			response = await fetcher(modelsUrl);
		} catch (error) {
			modelsLoading.value = false;
			modelsError.value = {
				code: "MODELS_NETWORK_ERROR",
				message: "模型列表加载失败（网络异常）",
				detail: error instanceof Error ? error.message.slice(0, ERROR_DETAIL_MAX_LENGTH) : undefined,
				scope: "models",
			};
			return;
		}
		if (!response.ok) {
			let detail = "";
			try {
				detail = await response.text();
			} catch {}
			modelsLoading.value = false;
			modelsError.value = {
				code: "MODELS_LOAD_FAILED",
				message: `模型列表加载失败（HTTP ${response.status}）`,
				statusCode: response.status,
				detail: detail ? detail.slice(0, ERROR_DETAIL_MAX_LENGTH) : undefined,
				scope: "models",
			};
			return;
		}
		let payload: { data?: { models?: unknown } } | undefined;
		try {
			payload = (await response.json()) as { data?: { models?: unknown } };
		} catch (error) {
			modelsLoading.value = false;
			modelsError.value = {
				code: "MODELS_LOAD_FAILED",
				message: "模型列表加载失败（响应解析异常）",
				detail: error instanceof Error ? error.message.slice(0, ERROR_DETAIL_MAX_LENGTH) : undefined,
				scope: "models",
			};
			return;
		}
		const list: AiChatModelOption[] = Array.isArray(payload?.data?.models) ? payload.data.models : [];
		modelsError.value = undefined;
		models.value = list;
		modelsLoading.value = false;
		if (options.initialProvider && list.some((item) => item.id === options.initialProvider)) {
			selectedProvider.value = options.initialProvider;
			return;
		}
		const stored = localStorage.getItem(PROVIDER_STORAGE_KEY);
		selectedProvider.value = list.some((item) => item.id === stored) ? stored! : (list[0]?.id ?? "");
	}

	const sourceAwareFetch: typeof fetch = async (input, init) => {
		const fetcher = options.fetch ?? globalThis.fetch;
		const requestStart = Date.now();
		const response = await fetcher(input, init);
		if (!response.ok) {
			/**
			 * 错误处理增强（spec 第四节第 1 点）：非 2xx 时在此拦截读正文存档——这是 statusCode
			 * 的唯一可靠来源（AI SDK 随后会自建无 statusCode 的 `Error(body)`）。读完后让 AI SDK
			 * 走既有 error 路径，status="error" 语义不变。
			 */
			let detail = "";
			try {
				detail = await response.text();
			} catch {}
			chatHttpError.value = { statusCode: response.status, detail: detail.slice(0, ERROR_DETAIL_MAX_LENGTH) };
			// 204/205/304 无 body：原样返回（重建 Response 带 body 会抛 TypeError）
			if (response.status === 204 || response.status === 205 || response.status === 304) return response;
			// body 已被本次 text() 消费：重建等价 Response（同 status/headers/正文），AI SDK 的 response.text() 仍可读到原文
			return new Response(detail, {
				status: response.status,
				statusText: response.statusText,
				headers: response.headers,
			});
		}
		if (!response.body) return response;
		const [rawCapture, responseStream] = response.body.tee();
		/**
		 * 在 captureStream 上挂 TransformStream：首次非空 chunk 触发 response-metadata 事件，
		 * ttftMs = firstChunkAt - requestStart。
		 */
		let firstChunkReported = false;
		const captureStream = rawCapture.pipeThrough(
			new TransformStream<Uint8Array, Uint8Array>({
				transform(chunk, controller) {
					if (!firstChunkReported) {
						firstChunkReported = true;
						emit?.({
							type: "response-metadata",
							conversationId,
							tags: ["chat", "response", "metadata"],
							properties: { ttftMs: Date.now() - requestStart },
						});
					}
					controller.enqueue(chunk);
				},
			}),
		);
		void collectSourceFrames(captureStream, (nextSources) => {
			const byId = new Map(capturedSources.value.map((source) => [source.id, source]));
			for (const source of nextSources) byId.set(source.id, source);
			capturedSources.value = [...byId.values()];
		}).catch(() => {});
		return new Response(responseStream, {
			status: response.status,
			statusText: response.statusText,
			headers: response.headers,
		});
	};
	const chat = useChat({
		api: resolveKnowledgeChatApi(options.api),
		id: conversationId,
		fetch: sourceAwareFetch,
		/**
		 * 错误处理增强（spec 第四节第 2 点）：AI SDK 报错时合成统一错误模型并 emit chat_error 进埋点管线。
		 * 优先消费 chatHttpError（CHAT_HTTP_ERROR，含 statusCode）；无 HTTP 语境时按 error 内容
		 * 合成 CHAT_STREAM_ERROR / UNKNOWN。合成后清空 chatHttpError 防跨请求残留。
		 */
		onError(error) {
			const http = chatHttpError.value;
			chatHttpError.value = undefined;
			const raw = error.message.trim();
			lastChatError.value = http
				? {
						code: "CHAT_HTTP_ERROR",
						message: `请求失败（HTTP ${http.statusCode}）`,
						statusCode: http.statusCode,
						detail: http.detail || undefined,
						scope: "chat",
					}
				: raw
					? {
							code: "CHAT_STREAM_ERROR",
							message: "对话处理失败",
							detail: raw.slice(0, ERROR_DETAIL_MAX_LENGTH),
							scope: "chat",
						}
					: { code: "UNKNOWN", message: "发生未知错误", scope: "chat" };
			emit?.({
				type: "chat_error",
				conversationId,
				tags: ["chat", "error"],
				error: {
					code: lastChatError.value.code,
					message: lastChatError.value.message,
					statusCode: lastChatError.value.statusCode,
					scope: "chat",
				},
			});
		},
		experimental_prepareRequestBody({ messages }) {
			const latestMessage = messages.at(-1);
			/**
			 * 每次 send 时按需采集最新 pageContext；
			 * 宿主未传 getPageContext 时（向后兼容）跳过 pageContext 字段。
			 */
			const pageContext = options.getPageContext?.();
			/**
			 * MS-3: 注入当前选中的 provider（缺省时由后端回退 activeProvider）。
			 * 该字段按 spec Requirement 8 进入白名单校验，非法值由后端 400 拒绝（plan 16.8 V3）。
			 */
			return {
				message: typeof latestMessage?.content === "string" ? latestMessage.content : "",
				conversationId,
				...(pageContext ? { pageContext } : {}),
				...(selectedProvider.value === "openai" || selectedProvider.value === "anthropic"
					? { provider: selectedProvider.value }
					: {}),
				...(selectedProvider.value && selectedProvider.value !== "openai" && selectedProvider.value !== "anthropic"
					? { model: selectedProvider.value }
					: {}),
			};
		},
	});
	/**
	 * MS-3: 立即异步拉取 /v1/models（满足 plan 16.5「void 立即调用」示意）。
	 * - 宿主已传 initialModels 时跳过自动拉取（测试与受控场景）。
	 * - 失败不再静默：modelsError 结构化上报（models 保持空数组 / selectedProvider 保持空串）。
	 *
	 * 注：仍保留由宿主主动控制的能力——返回 refreshModels 函数，宿主可按需手动触发
	 * （如 SSR 阶段延迟到 onMounted、注册表变更后刷新等场景）。
	 */
	if (!options.initialModels) {
		void loadModels();
	}
	const activeRequest = ref<ActiveRequest>();
	let nextRequestId = 0;
	const sourcesByAssistantMessageId = ref<Record<string, AiChatSource[]>>({});
	const sources = computed(() => {
		const byId = new Map(capturedSources.value.map((source) => [source.id, source]));
		for (const source of (chat.data.value ?? []).flatMap(toSources)) byId.set(source.id, source);
		return [...byId.values()];
	});
	const targetAssistantMessageId = computed(() => {
		const request = activeRequest.value;
		if (!request) return;
		if (
			request.targetAssistantMessageId &&
			chat.messages.value.some((message) => message.id === request.targetAssistantMessageId)
		) {
			return request.targetAssistantMessageId;
		}
		return chat.messages.value.find(
			(message) => message.role === "assistant" && !request.knownMessageIds.has(message.id),
		)?.id;
	});

	watch(targetAssistantMessageId, (messageId) => {
		const request = activeRequest.value;
		if (!request || !messageId || request.targetAssistantMessageId === messageId) return;
		activeRequest.value = { ...request, targetAssistantMessageId: messageId };
	});

	watch([targetAssistantMessageId, sources], ([messageId, requestSources]) => {
		if (!messageId) return;
		sourcesByAssistantMessageId.value = {
			...sourcesByAssistantMessageId.value,
			[messageId]: requestSources,
		};
	});

	const messages = computed<AiChatMessage[]>(() =>
		chat.messages.value.map((message) => {
			const mappedSources = sourcesByAssistantMessageId.value[message.id];
			const pendingSources = message.id === targetAssistantMessageId.value ? sources.value : undefined;
			const messageSources = mappedSources?.length ? mappedSources : pendingSources;
			return {
				id: message.id,
				role: message.role === "assistant" ? "assistant" : "user",
				content: message.content,
				...(messageSources?.length ? { sources: messageSources } : {}),
			};
		}),
	);
	const isResponding = computed(() => chat.status.value === "submitted" || chat.status.value === "streaming");
	/**
	 * 错误处理增强（spec 第四节第 4 点）：按 3.1 码表合成完整展示串。
	 * 优先级：RAG_NOT_CONFIGURED 友好文案（既有特判保留）> onError 合成错误（含 HTTP {statusCode} 与正文摘要）> 原始 message 兜底。
	 * 保持 string 类型向后兼容（Shell / 三容器零改动）。
	 */
	const errorMessage = computed(() => {
		if (!chat.error.value) return;
		const raw = chat.error.value.message;
		if (raw.includes("RAG_NOT_CONFIGURED")) return "知识库服务尚未配置，请稍后再试。";
		const synthesized = lastChatError.value;
		if (!synthesized) return raw;
		return synthesized.detail ? `${synthesized.message}：${synthesized.detail}` : synthesized.message;
	});

	/** 错误处理增强（spec 第四节第 5 点）：header 状态位——chat 失败期间显示「连接异常」，恢复后回「本地助手」。 */
	const headerStatus = computed(() => (chat.error.value ? "连接异常" : "本地助手"));

	/** 发送一条非空用户消息。 */
	async function send(message: AiChatMessage) {
		const content = message.content.trim();
		if (!content) return;
		const requestId = ++nextRequestId;
		activeRequest.value = {
			requestId,
			knownMessageIds: new Set(chat.messages.value.map((item) => item.id)),
			stopped: false,
			completionNotified: false,
		};
		chat.setData(undefined);
		capturedSources.value = [];
		/**
		 * ai-vue AiChatMessage 携带 sources/component/itemType/data 等渲染指令，
		 * @ai-sdk/vue 的 CreateMessage 不识别这些字段——AI SDK 不会读它们，丢失不影响 chat 行为。
		 * 显式 narrow 出 id/role/content 三字段后再 cast，避免触发 noUnusedParameters 等隐性问题。
		 */
		const sdkMessage = { id: message.id, role: message.role, content } as Parameters<typeof chat.append>[0];
		await chat.append(sdkMessage);

		const request = activeRequest.value;
		if (!request || request.requestId !== requestId || request.stopped || request.completionNotified) return;
		if (chat.error.value) return;
		const hasNewAssistantMessage = chat.messages.value.some(
			(item) => item.role === "assistant" && !request.knownMessageIds.has(item.id),
		);
		if (!hasNewAssistantMessage) return;

		activeRequest.value = { ...request, completionNotified: true };
		options.onResponseComplete?.();
	}

	/** 中止当前 SDK 请求并保留已接收的流内容。 */
	function stop() {
		const request = activeRequest.value;
		if (request && !request.stopped) {
			activeRequest.value = { ...request, stopped: true };
		}
		chat.stop();
	}

	/** 清除当前 SDK 错误，使对话可继续输入。 */
	function clearError() {
		chat.error.value = undefined;
	}

	return {
		messages,
		isResponding,
		errorMessage,
		send,
		stop,
		clearError,
		models,
		modelsError,
		modelsLoading,
		headerStatus,
		selectedProvider,
		selectModel,
		refreshModels: loadModels,
	};
}
