import { resolve } from "node:path";

import { getAiVueAliases } from "./workspace-aliases";

const debugShimEntry = resolve(__dirname, "shims/debug.ts");

/**
 * 只有显式 `NITRO_PRESET=cloudflare-module` 才发布 Worker。
 * 默认 `nuxt build` 仍是 node-server，避免改掉 CI 对 `.output/server` 的门禁。
 * Worker 构建必须追踪依赖；win32 的 `trace: false` 只留给 node 构建，否则 workerd 会缺包。
 */
const cloudflareWorkerBuild = process.env.NITRO_PRESET === "cloudflare-module";

export default defineNuxtConfig({
	extends: ["shadcn-docs-nuxt"],

	/** Nuxt 4.6 会把 buildDir 迁走，内容库快照会空。固定在包内 .nuxt。 */
	buildDir: ".nuxt",

	/** Nuxt 4 文档站实测值。不改 API 的 2024-09-19 契约。 */
	compatibilityDate: "2025-05-13",

	ogImage: {
		enabled: false,
	},

	app: {
		head: {
			link: [{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }],
		},
	},

	alias: getAiVueAliases(),

	vite: {
		resolve: {
			alias: [
				{
					find: /^debug$/,
					replacement: debugShimEntry,
				},
			],
		},
		optimizeDeps: {
			// element-plus 由 .client 插件引入，不在 Nuxt optimizeDeps 扫描入口内，
			// 其整棵依赖树（含 dayjs、@braintree/sanitize-url 等 CJS 包）会以原始产物直出，
			// 缺少 CJS->ESM interop 导致客户端 entry 执行失败、整站无法水合。
			// 整包纳入预构建后 esbuild 会递归打包全部传递依赖。
			// shadcn-docs-nuxt 的 mermaid.client 插件动态导入 mermaid（其 chunk 裸导入 dayjs），
			// 不在扫描入口内，须用嵌套语法显式纳入预构建获得 CJS->ESM interop。
			include: ["element-plus", "shadcn-docs-nuxt > mermaid"],
			exclude: ["@tailwindcss/oxide", "@tailwindcss/oxide-win32-x64-msvc"],
		},
		ssr: {
			optimizeDeps: {
				exclude: ["@tailwindcss/oxide", "@tailwindcss/oxide-win32-x64-msvc"],
			},
		},
	},

	i18n: {
		defaultLocale: "zh-CN",
		locales: [
			{
				code: "zh-CN",
				name: "简体中文",
			},
		],
	},

	icon: {
		serverBundle: {
			collections: ["lucide"],
		},
		clientBundle: {
			scan: true,
			sizeLimitKb: 512,
		},
	},

	nitro: {
		...(cloudflareWorkerBuild
			? {
					preset: "cloudflare-module",
					cloudflare: {
						deployConfig: true,
						nodeCompat: true,
						wrangler: {
							name: "small-alice-ai-vue-doc",
						},
					},
				}
			: process.platform === "win32"
				? {
						// win32 禁用 Nitro externals 全量追踪是 #11 OOM 修复的有意决策，勿回退。
						// 已知副作用：@nuxt/image 构建后会告警 sharp 二进制未打进产物（trace 关闭必然为空）。
						// 本地 preview 不受影响：Node 会从工作区 node_modules 向上解析到 sharp。
						externals: {
							trace: false,
						},
					}
				: {}),
		// 曾为 Linux/CI 分支补过 externals.traceInclude: ["sharp"]，实机证伪（Vercel linux 构建
		// dpl_AnX24PMQQVfGh6QigwLrZeEWyURS）：nitro 在 pnpm 环境下把 "sharp" resolve 成
		// "<pkg>/sharp" 伪路径交给 @vercel/nft，emitDependency 对不存在的文件直接抛
		// "File .../sharp does not exist" 硬错误，构建失败。且本 Vercel 项目部署产物是
		// docs/.vitepress/dist，ai-vue-doc 的 .output 仅作构建门禁，traceInclude 无部署收益。
		// 结论：所有平台均不配置 traceInclude；@nuxt/image 的 sharp 警告按良性噪音处理。
	},
});
