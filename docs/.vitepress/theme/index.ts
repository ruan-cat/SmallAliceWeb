import aiChatVitePressPlugin, { AiChatVitePressShell } from "@ruan-cat-drill-doc/ai-vitepress-plugins/client";
import "@ruan-cat-drill-doc/ai-vitepress-plugins/client/style.css";
import { defineRuancatPresetTheme } from "@ruan-cat/vitepress-preset-config/theme";
import type { Theme } from "vitepress";
import { h } from "vue";

// 增加用户自定义样式
import "./style.css";

const baseTheme = defineRuancatPresetTheme();
const BaseLayout = (baseTheme as Theme).extends?.Layout;

/** 助手打开时页面滚动口在文档列。页内锚点改滚这一列，而不是已经锁住的视口。 */
function scrollDockedDocumentToHash() {
	const dockOpen = document.documentElement.style.getPropertyValue("--ai-chat-dock-width");
	if (!dockOpen || !location.hash) return;
	const id = decodeURIComponent(location.hash.slice(1));
	document.getElementById(id)?.scrollIntoView({ block: "start" });
}

/** 目录和页内链接被主题拦截默认跳转后，补一次文档列滚动。 */
function installDockDocumentScroll() {
	if (typeof window === "undefined") return;
	const scroll = () => requestAnimationFrame(scrollDockedDocumentToHash);
	document.addEventListener("click", (event) => {
		const target = event.target;
		if (!(target instanceof Element) || !target.closest("a[href^='#']")) return;
		scroll();
	});
	window.addEventListener("popstate", scroll);
	scroll();
}

export default {
	...baseTheme,
	Layout() {
		if (!BaseLayout) return null;

		return h(BaseLayout, null, {
			"layout-bottom": () => h(AiChatVitePressShell),
		});
	},
	enhanceApp(context) {
		baseTheme.enhanceApp?.(context);
		context.app.use(aiChatVitePressPlugin);
		installDockDocumentScroll();
	},
} satisfies Theme;
