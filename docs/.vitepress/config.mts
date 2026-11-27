import fs from "node:fs";
import { provider } from "std-env";
import { setUserConfig, setGenerateSidebar, addChangelog2doc } from "@ruan-cat/vitepress-preset-config/config";
import { installVitePressHeadingAnchors } from "@ruan-cat-drill-doc/ai-rag-core";

// 为文档添加自动生成的changelog
addChangelog2doc({
	// 设置changelog的目标文件夹
	target: "./docs",
	// 设置changelog顶部的yaml数据。通常是排序
	data: {
		order: 1000,
		dir: {
			order: 1000,
		},
	},
});

/**
 * 判断是否应在当前环境中禁用 git-changelog 插件。
 *
 * Vercel CLI 直接上传部署（非 Git 集成克隆）时，构建目录没有 .git 目录，
 * 会导致 @nolebase/vitepress-plugin-git-changelog 在 buildStart 阶段执行
 * git config --local core.quotepath false 时失败（exit code 128）。
 *
 * 仅在 Vercel 环境且构建目录无 .git 时禁用，其余环境保留插件以维持 changelog 功能。
 */
function shouldDisableGitChangelog(): boolean {
	if (provider !== "vercel") {
		return false;
	}
	return !fs.existsSync(".git");
}

const userConfig = setUserConfig(
	{
		title: "小爱丽丝官网",
		description: "天才小爱丽丝，冲鸭！",
		lang: "zh",

		head: [
			["link", { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }],
			// dev-only：元素指认拾取器（点选 DOM 生成引用卡给 AI agent），build 产物不含
			// 内联项先置 AUTO 标志，拾取器脚本据此在本地域名下自动点亮
			...(process.env.NODE_ENV === "development"
				? [
						["script", { innerHTML: "window.__ELEMENT_PICKER_AUTO__ = true;" }],
						["script", { src: "/element-picker.js" }],
					]
				: []),
		],

		themeConfig: {
			socialLinks: [
				{
					icon: "github",
					link: "https://github.com/ruan-cat",
				},
			],

			nav: [
				{
					text: "关于本站",
					link: "/about/",
				},
				{
					text: "仓库地址",
					link: "https://github.com/ruan-cat/SmallAliceWeb",
				},
			],
		},

		// 钻头项目有很多emf矢量图 需要添加到vite的assetsInclude中
		vite: {
			assetsInclude: ["**/*.emf"],
			server: {
				/**
				 * dev 联调代理：把 /v1/* 相对路径转发到本地 Nitro API（默认 3000 端口）。
				 *
				 * useKnowledgeChat 的默认聊天路径是同源相对路径（/v1/chat、/v1/models），
				 * 该路径仅在生产的「同源代理」模式下可用（plan 19.7）；本地 dev 缺少代理时，
				 * /v1/models 会被 Vite fallback 成 index.html，导致 loadModels 静默失败、
				 * 模型切换选择器永不渲染（2026-09-29 MS-3 dev 联调 bug）。
				 */
				proxy: {
					/**
					 * Windows 上 localhost 先解析到 127.0.0.1。
					 * 3000 的 IPv4 被 VS Code 预览占用时，Nitro 只听在 [::1]:3000。
					 */
					"/v1": {
						target: "http://[::1]:3000",
						changeOrigin: true,
					},
				},
			},
		},

		markdown: {
			config(markdown) {
				installVitePressHeadingAnchors(markdown);
			},
		},
	},
	{
		plugins: {
			gitChangelog: shouldDisableGitChangelog()
				? false
				: {
						repoURL: () => "https://github.com/ruan-cat/SmallAliceWeb",
						maxGitLogCount: 10,
						include: ["**/*.md", "!node_modules", "!drill-docx/**"],
					},
		},
	},
);

// 侧边栏配置必须单独赋值
// @ts-ignore
userConfig.themeConfig.sidebar = setGenerateSidebar({
	documentRootPath: "./docs",
	collapsed: true,
	/** 文档未维护 frontmatter `order`，关闭预设默认的 YAML 排序。 */
	sortMenusByFrontmatterOrder: false,
	/** 按标题中的数字自然排序，避免字典序将 `2` 排在 `19`、`20` 后。 */
	sortMenusOrderNumericallyFromTitle: true,
});

export default userConfig;
