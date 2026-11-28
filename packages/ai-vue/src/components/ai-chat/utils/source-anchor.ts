import type { AiChatSource } from "../types";

/** 匹配助手回答中的 `[来源N]` 引用标记；N 为 1 起算的来源序号。 */
const SOURCE_MARKER_PATTERN = /\[来源(\d+)\]/g;

/**
 * 转义 Markdown 链接目标中的括号：避免 `)` 提前闭合链接、`(` 破坏解析。
 */
function escapeHref(href: string): string {
	return href.replace(/[()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * 转义 Markdown 链接 title 中的双引号、反斜杠与换行，防止 title 提前闭合或跨行。
 */
function escapeTitle(title: string): string {
	return title
		.replace(/\\/g, "\\\\")
		.replace(/"/g, "&quot;")
		.replace(/\r\n?|\n/g, " ");
}

/**
 * 将来源的 label 与可选 snippet 组合成 Markdown 链接 title 文本。
 */
function buildTitle(source: AiChatSource): string {
	const parts = [source.label];
	if (source.snippet) parts.push(source.snippet);
	return escapeTitle(parts.join(" — "));
}

/**
 * 把回答文本中的 `[来源N]` 标记转成指向 `sources[N-1].sourceHref` 的 Markdown 链接，
 * 以便既有 MarkdownRender 直接渲染成可点击锚点。
 *
 * - N 越界、来源缺失或 `sourceHref` 为空时保留原标记，不生成坏链接。
 * - label 与 snippet 写入 title 属性以展示来源标题与内容片段，不做富文本注入。
 *
 * @param content 原始回答文本
 * @param sources 该回答携带的来源数组
 */
export function renderSourceAnchors(content: string, sources: readonly AiChatSource[] | undefined): string {
	if (!content || !sources?.length) return content;

	return content.replace(SOURCE_MARKER_PATTERN, (marker, rawIndex: string) => {
		const index = Number(rawIndex);
		const source = sources[index - 1];
		if (!source?.sourceHref) return marker;

		const href = escapeHref(encodeURI(source.sourceHref));
		return `${marker}(${href} "${buildTitle(source)}")`;
	});
}
