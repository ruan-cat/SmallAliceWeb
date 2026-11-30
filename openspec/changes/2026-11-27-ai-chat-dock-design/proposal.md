## 1. Why

在 [drill.ruan-cat.com](https://drill.ruan-cat.com) 阅读文档时，右下角助手仍是覆盖在页面上的浮动停靠，模型选择用 Element Plus 的 `el-segmented`，气泡和输入区沿用 `vue-element-plus-x` 默认皮。品牌色已经对齐，圆角、密度、空态和模型菜单与文档站浅色壳不一致。`DESIGN.md` 与 `designs/` 已经把目标皮和交互写成同一套语言，这一变更把该规格落成可执行的代码任务，不改检索与生成链路。

## 2. What Changes

- 文档站助手从「右下角浮层」改为与文档列并排的整高面板：文档列变窄且仍可滚动，面板不是 `aria-modal`，也不盖遮罩。
- 面板左缘可拖拽。默认宽 440px，最小 320px，最大 `min(720px, 工作区宽度的 62%)`。窄于 720px 时面板占满该列且不提供拖拽。展开和收起用 320ms 抽屉曲线，拖拽过程不播过渡。
- 页头只保留标题「文档助手」。**BREAKING**：文档站不再展示缺省状态行「本地助手」。未传入 `headerStatus` 的其它宿主若依赖这句缺省文案，需要显式传入。
- 空态标题为「问这一页」，并给出三条示例问题。用户消息右对齐、助手消息不再套一层默认气泡外盒。参考资料、停止生成、回复通知三态、可关闭对话错误条保持现有行为。
- 模型选择从输入区上方的 `el-segmented` 改为输入底栏左侧的单层分组 popover。候选数大于 4 才显示搜索。选中项无底色、行尾勾。pending 行用圆点且不可选。目录失败时菜单内有错误条和重试。选中或 Esc 后关闭菜单，焦点回到 `XSender` 输入区。
- 补齐面板圆角 16px、菜单圆角 12px、控件圆角 8px，以及触发器 28px / 13px / 行高 20px、选项最小高度 34px。浅色值走文档站桥接，深色值走包内 fallback。
- 发送按钮仍由 `XSender` 根据 `senderState.isEmpty || props.disabled` 禁用，不自绘第二套发送按钮。文档站保持 `variant="no-shadow"`。
- 不改 `vue-element-plus-x` 与 Element Plus 的库源码。不引入 `@ai-sdk/vue`、Tailwind 或 shadcn AI Elements。不实现思考档滑杆，不拷贝厂商 Logo。

## 3. Capabilities

### 3.1 New Capabilities

（无。并排面板、拖拽和模型菜单都是既有对话 UI 的行为补齐，不新开一条能力路径。）

### 3.2 Modified Capabilities

- `ai-rag/chat-ui`：在保留 Bubble、BubbleList、XSender 与 markstream-vue 主线的前提下，增加并排面板、宽度拖拽、页头、空态、模型 popover 与圆角密度令牌。不改写「唯一对话 UI 主线」「唯一流式 Markdown 主线」「停止生成」等既有需求的正文。

## 4. Impact

- **代码**：`packages/ai-vue` 的 `AiChat.vue`、`AiChatFloatingButton.vue`、`types.ts`、`styles/index.scss`，以及新增的模型选择组件；`packages/ai-vitepress-plugins` 的 `AiChatVitePressShell.vue` 与 `client/style.css`；文档站主题 `docs/.vitepress/theme/index.ts` 与 `docs/.vitepress/theme/style.css` 只负责把文档列让出面板宽度。`packages/ai-vue-doc` 不改 Nuxt 外壳，组件演示会跟着 `ai-vue` 的样式走。
- **构建**：文档站解析的是这两个包的 `dist` 导出。浏览器验收前必须先构建 `@ruan-cat-drill-doc/ai-vue` 与 `@ruan-cat-drill-doc/ai-vitepress-plugins`，否则站点仍显示旧皮。
- **与 `2026-10-31-ai-rag-phase4` 的边界**：该 change 主体在 `packages/ai-rag-api` 与 `packages/ai-rag-core`。文件交集只有 `AiChat.vue` 与 `AiChatVitePressShell.vue` 的任务 2.6（答案内引用锚点）。本变更不改 phase4 工件。正文内 `[来源 N]` 锚点原计划留给 phase4 2.6，但 11-29 的提交 `1a65ed7` 已在本变更内提前实现 `renderSourceAnchors`（两套模板分支接入，页脚来源链接仍保留，见 `tasks.md` 第 9 节）。phase4 的 2.6 应等本变更的模板稳定后以现有实现为基线，避免重复。
- **测试面**：包内 vitest；本地 `pnpm run docs:dev`（8080）加 Nitro API（3000）；本地生产构建后的 `pnpm run docs:preview`；线上验收认 Worker `small-alice-web-docs` 在 `https://drill.ruan-cat.com` 与 `https://small-alice-web.ruan-cat.com` 上的视口。`dev` 或 `main` 的文档站 workflow 成功上传后都算这次验收，因为两条分支部署的是同一个 Worker。仓库没有云端 Preview，也没有 Playwright。
- **非目标**：不改 RAG 检索、重排、同步、评估；不把文档站改回 `container-with-shadow`；不执行 `wrangler deploy` 或 `vercel deploy`；不提交当前工作区里无关的 `prompts/` 改动。
