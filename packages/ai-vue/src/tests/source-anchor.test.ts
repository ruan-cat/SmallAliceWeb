import { describe, expect, test } from "vitest";
import type { AiChatSource } from "../components/ai-chat/types";
import { renderSourceAnchors } from "../components/ai-chat/utils/source-anchor";

const sampleSources: AiChatSource[] = [
	{ id: "s1", label: "来源一", sourceHref: "/guide#安装" },
	{ id: "s2", label: "来源二", sourceHref: "/api/配置#config", snippet: "配置片段" },
];

describe("renderSourceAnchors", () => {
	test("单个标记转换为指向对应来源的 Markdown 链接", () => {
		expect(renderSourceAnchors("答案见[来源1]。", sampleSources)).toBe(
			'答案见[来源1](/guide#%E5%AE%89%E8%A3%85 "来源一")。',
		);
	});

	test("多个与重复标记全部转换且各自指向正确来源", () => {
		const result = renderSourceAnchors("[来源1] 与 [来源2]，再看 [来源1]", sampleSources);

		expect(result).toBe(
			'[来源1](/guide#%E5%AE%89%E8%A3%85 "来源一") 与 [来源2](/api/%E9%85%8D%E7%BD%AE#config "来源二 — 配置片段")，再看 [来源1](/guide#%E5%AE%89%E8%A3%85 "来源一")',
		);
	});

	test("越界序号保留原标记", () => {
		expect(renderSourceAnchors("见[来源3]与[来源0]", sampleSources)).toBe("见[来源3]与[来源0]");
	});

	test("缺失或空 sourceHref 保留原标记", () => {
		const sources: AiChatSource[] = [
			{ id: "s1", label: "来源一", sourceHref: "" },
			{ id: "s2", label: "来源二", sourceHref: "/ok" },
		];

		expect(renderSourceAnchors("[来源1] 有效 [来源2]", sources)).toBe('[来源1] 有效 [来源2](/ok "来源二")');
	});

	test("title 中的 label 与 snippet 经过转义，避免破坏 Markdown 结构", () => {
		const sources: AiChatSource[] = [
			{
				id: "s1",
				label: '标题 "A" \\ 结束',
				sourceHref: "/a(b)#x",
				snippet: "第一行\n第二行",
			},
		];

		expect(renderSourceAnchors("[来源1]", sources)).toBe(
			'[来源1](/a%28b%29#x "标题 &quot;A&quot; \\\\ 结束 — 第一行 第二行")',
		);
	});

	test("无标记或空来源时原样返回内容", () => {
		expect(renderSourceAnchors("普通回答", sampleSources)).toBe("普通回答");
		expect(renderSourceAnchors("答案见[来源1]。", undefined)).toBe("答案见[来源1]。");
		expect(renderSourceAnchors("答案见[来源1]。", [])).toBe("答案见[来源1]。");
	});
});
