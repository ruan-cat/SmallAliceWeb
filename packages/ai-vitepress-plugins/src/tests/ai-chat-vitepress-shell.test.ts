import { afterEach, describe, expect, test, vi } from "vitest";
import { createApp, defineComponent, h, nextTick, type App } from "vue";

const captured = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }));

vi.mock("vitepress", () => ({
	withBase: (path: string) => path,
	useRoute: () => ({ path: "/guide/intro" }),
	useData: () => ({ title: { value: "指南" }, frontmatter: { value: {} } }),
}));

vi.mock("@ruan-cat-drill-doc/ai-vue", async () => {
	const { defineComponent, h } = await import("vue");
	return {
		AiChatFloatingButton: defineComponent({
			name: "AiChatFloatingButton",
			props: {
				headerTitle: String,
				headerStatus: String,
				exampleQuestions: Array,
				variant: String,
				modelsLoading: Boolean,
			},
			setup(props) {
				captured.props.push(props);
				return () => h("section", { class: "ai-chat-floating-button" });
			},
		}),
	};
});

vi.mock("../client/composables/useKnowledgeChat", async () => {
	const { ref } = await import("vue");
	return {
		useKnowledgeChat() {
			return {
				messages: ref([]),
				isResponding: ref(false),
				errorMessage: ref(),
				send: vi.fn(),
				stop: vi.fn(),
				clearError: vi.fn(),
				models: ref([]),
				modelsError: ref(),
				modelsLoading: ref(true),
				headerStatus: ref("本地助手"),
				selectedProvider: ref(""),
				selectModel: vi.fn(),
				refreshModels: vi.fn(),
			};
		},
	};
});

vi.mock("../client/composables/useChatCompletionAttention", () => ({
	useChatCompletionAttention: () => ({
		permission: refPermission("default"),
		canRequestPermission: refPermission(true),
		requestPermission: vi.fn(),
		markCompleted: vi.fn(),
	}),
}));

import { AiChatVitePressShell } from "../client";

/** 注意力桩里的 ref 必须在 vue 导入之后创建，这里用普通值交给模板。 */
function refPermission(value: string | boolean) {
	return value;
}

const mountedApps: App[] = [];

afterEach(() => {
	for (const app of mountedApps.splice(0)) app.unmount();
	document.body.innerHTML = "";
	captured.props.length = 0;
});

describe("AiChatVitePressShell 文档站绑定", () => {
	test("页头、示例问题、无 Shadow 和加载占位按规格传入", async () => {
		const host = document.createElement("div");
		document.body.append(host);
		const app = createApp(AiChatVitePressShell);
		app.mount(host);
		mountedApps.push(app);
		await nextTick();

		const props = captured.props.at(-1);
		expect(props?.headerTitle).toBe("文档助手");
		expect(props?.headerStatus).toBeUndefined();
		expect(props?.exampleQuestions).toEqual(["这一页在讲什么", "把步骤列成清单", "这个配置有什么风险"]);
		expect(props?.variant).toBe("no-shadow");
		expect(props?.modelsLoading).toBe(true);
	});
});
