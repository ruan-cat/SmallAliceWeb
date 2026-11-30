## 0. 长任务执行约定

本文件是 `2026-11-27-ai-chat-dock-design` 的唯一任务源。执行时按 `do-long-task`：一次只做一个任务，验证通过再勾选。发现遗漏先把任务写回本文件，再改代码。

行为以 `specs/ai-rag/chat-ui/spec.md` 为准，做法以 `design.md` 为准。不修改 `openspec/changes/2026-10-31-ai-rag-phase4/`。正文内引用锚点已在提交 `1a65ed7` 实现（见第 9 节），原「不实现正文内引用锚点」的禁令已作废。不改 `packages/ai-rag-api`。不把文档站改成 `container-with-shadow`。不安装 Playwright，不执行 `wrangler deploy` 或 `vercel deploy`。

提交不自动进行。切片在 `design.md` 第 5.1 节，而且只在使用者明确要求时提交。不把仓库里已有的 `prompts/` 改动纳入。

执行开始后，在本 change 根目录维护 `agent-progress.md` 与 `agent-findings.md`。进度文件保持覆盖式快照，不超过 40 行。证据只写到 `openspec/changes/2026-11-27-ai-chat-dock-design/evidence/`，文件名使用 `YYYY-MM-DD-*.md`。不要在 change 根目录另放过程文档。

浏览器任务遵守这些既有约束：文档站读的是包的 `dist`，验收前先构建；`curl -s -m 5` 确认页面有响应后再打开浏览器；agent-browser 使用独立 session，并在同一次 batch 里完成打开、操作和取证；布局以视口截图为准。发送按钮是否可用，先由人用物理键盘输入，再看输入组件的空状态和按钮 `disabled`。

模型分档以 `design.md` 第 3.8 节为准。低是 `composer-2.5-fast`，中是 `composer-2.5`，高是 `grok-4.7-high`。每条任务末尾的「推荐模型」是执行该条的模型。低模型同一条失败两次就停，把命令输出交给高模型看失败原因，不让低模型第三次重试。高模型的审核条只写结论，不替低、中模型重写文件。

## 1. 试点批次

> 目的：先把模型菜单和尺寸变量做成可单测的小闭环，再动 `AiChat.vue`。
> 完成标准：新组件测试通过，`index.scss` 写出规格里的尺寸变量，现有 `ai-vue` 测试仍然通过。
> 模型：1.1 与 1.4 用高，1.2 用中，1.3 用低。

- [x] 1.1 [新增] `packages/ai-vue/src/tests/ai-model-select.test.ts` - 为尚未存在的模型菜单写失败用例：候选数大于 4 才有搜索，等于 4 时没有搜索，无分组字段时只有一个分组标题，选中项无底色且行尾有勾，占位行不可选，目录错误时菜单内有错误条和重试，上下方向键只在可选行之间移动，Enter 确认当前高亮项，Esc 与 Enter 会关闭并要求焦点回到输入区。验收：该文件可被 vitest 收集；在 1.2 完成前对应用例失败，1.2 完成后通过。推荐模型：`grok-4.7-high`。
- [x] 1.2 [新增] `packages/ai-vue/src/components/ai-chat/parts/AiModelSelect.vue` - 实现单层分组菜单。组件只接收候选、当前 id、加载占位和错误文案，向外发出选择与重试，不发网络请求。没有候选且没有错误时不渲染触发器。触发器字号 13px、行高 20px，选项最小高度 34px。验收：`pnpm --filter @ruan-cat-drill-doc/ai-vue exec vitest run src/tests/ai-model-select.test.ts` 通过。推荐模型：`composer-2.5`。
- [x] 1.3 [修改] `packages/ai-vue/src/styles/index.scss` - 增加 `--ai-chat-radius-panel: 16px`、`--ai-chat-radius-menu: 12px`、`--ai-chat-radius-control: 8px`、`--ai-chat-model-trigger-height: 28px`，并把面板容器圆角改为 16px。用户消息右对齐，背景为抬升表面加边框，圆角 `12px 12px 4px 12px`，最大宽度 80%。助手消息左对齐，并用样式去掉默认气泡外盒的底和边；消息仍由现有 Bubble 与 BubbleList 渲染，不新增本地气泡组件。回复通知控件与输入卡片左缘对齐。验收：上述变量、圆角、对齐和气泡覆盖出现在该文件；`pnpm --filter @ruan-cat-drill-doc/ai-vue run test` 通过。推荐模型：`composer-2.5-fast`。
- [x] 1.4 [验证] `packages/ai-vue/src/components/ai-chat/parts/AiModelSelect.vue` - 只审核 1.1 到 1.3 的 diff 和测试输出，对照规格里的搜索、键盘、焦点、触发器 13px/20px、选项最小高度 34px、用户消息右对齐与助手消息去掉默认气泡外盒。不改文件。不通过时退回 1.2 或 1.3。验收：测试命令仍通过，审核结论写明通过或退回条目。推荐模型：`grok-4.7-high`。

## 2. 主体任务：类型、阴影样式与空态

> 模型：四条都用低。本节不单独开高模型审核。

- [x] 2.1 [修改] `packages/ai-vue/src/styles/shadow-scoped.ts` - 把 1.3 的尺寸变量、面板圆角、用户消息对齐与边框、助手消息默认气泡外盒覆盖、通知控件左缘对齐同步到 Shadow 样式副本。验收：两份样式里的这些规则一致；`pnpm --filter @ruan-cat-drill-doc/ai-vue run test` 通过。推荐模型：`composer-2.5-fast`。
- [x] 2.2 [修改] `packages/ai-vue/src/components/ai-chat/types.ts` - 为 `AiChatModelOption` 增加可选 `group`。为 `AiChatProps` 增加可选 `modelsLoading`。把 `headerStatus` 与 `selectedModelId` 的注释改成：状态行仅在传入非空文案时显示，选中态由模型菜单呈现。不删除 `id`、`label`、`model`。验收：`pnpm --filter @ruan-cat-drill-doc/ai-vue run typecheck` 通过。推荐模型：`composer-2.5-fast`。
- [x] 2.3 [修改] `packages/ai-vue/src/components/ai-chat/parts/AiChatExampleQuestions.vue` - 把示例区标题从「试试这些问题：」改为「问这一页」。验收：组件模板含「问这一页」。推荐模型：`composer-2.5-fast`。
- [x] 2.4 [修改] `packages/ai-vue/src/tests/ai-chat-example-questions.test.ts` - 增加标题断言，期望文本为「问这一页」。验收：`pnpm --filter @ruan-cat-drill-doc/ai-vue exec vitest run src/tests/ai-chat-example-questions.test.ts` 通过。推荐模型：`composer-2.5-fast`。

## 3. 主体任务：宽度拖拽

> 模型：3.1 用高，把原型里的宽度公式写成测试。3.2 用中，只按测试实现。

- [x] 3.1 [新增] `packages/ai-vue/src/tests/use-dock-resize.test.ts` - 覆盖默认 440、最小 320、最大 `min(720, 工作区 62%)`、越界松手回弹、方向键 16px、Shift 为 48px、工作区宽度小于 720 时不可拖。验收：文件可被 vitest 收集；3.2 完成前失败，完成后通过。推荐模型：`grok-4.7-high`。
- [x] 3.2 [新增] `packages/ai-vue/src/composables/useDockResize.ts` - 实现 3.1 的纯计算。橡皮筋衰减的手感对齐 `designs/ai-chat-widget.html` 里的拖拽函数，不另写一套公式。验收：`pnpm --filter @ruan-cat-drill-doc/ai-vue exec vitest run src/tests/use-dock-resize.test.ts` 通过。推荐模型：`composer-2.5`。

## 4. 主体任务：接入对话组件

> 模型：4.1 到 4.4 用中。4.5 与 4.6 用高，只审核双模板、发送按钮和页头，不重写。

- [x] 4.1 [修改] `packages/ai-vue/src/tests/ms4-model-picker.test.ts` - 保留「无候选且无错误时不渲染」和「错误可重试」。把 `el-segmented` 断言改为模型菜单：触发器位于输入区底部左侧，回复进行中仍可打开。验收：该文件的 vitest 在 4.3 完成后通过。推荐模型：`composer-2.5`。
- [x] 4.2 [修改] `packages/ai-vue/src/tests/ai-chat.test.ts` - 改写「不传 headerStatus 时文案为本地助手」：不传时状态行不出现，标题缺省仍是「AI 对话」；传入非空 `headerStatus` 时状态行显示该文案。保留停止生成、错误条和来源链接用例。验收：该文件在 4.3 与 4.4 完成后通过。推荐模型：`composer-2.5`。
- [x] 4.3 [修改] `packages/ai-vue/src/components/ai-chat/AiChat.vue` - 两套模板分支都移除 `ElSegmented`。接入 `AiModelSelect`，并把 `modelsLoading` 传下去。发送按钮仍使用 `XSender` 内部按钮；触发器放进已有插槽，没有插槽时用样式放到输入卡片底部左侧。两套分支里的 `notification-control` 插槽包进 `class="ai-chat__notification-control"`。有 `exampleQuestions` 时展示 2.3 的空态。页脚来源链接保留。本条原写「不新增正文 `[来源 N]` 解析」，该禁令已被 11-29 的 `1a65ed7` 取代，见第 9 节。验收：`pnpm --filter @ruan-cat-drill-doc/ai-vue exec vitest run src/tests/ms4-model-picker.test.ts src/tests/ai-chat.test.ts` 通过，且文件中不再出现 `el-segmented`。推荐模型：`composer-2.5`。
- [x] 4.4 [修改] `packages/ai-vue/src/components/ai-chat/AiChatFloatingButton.vue` - 页头标题继续缺省为「AI 对话」。去掉可见的「AI」字标。状态行只在 `headerStatus` 为非空字符串时渲染。打开后面板为右侧整高区域，`role="region"`，左缘分隔条接入 `useDockResize`，并把当前宽度写到文档根节点的 `--ai-chat-dock-width`，关闭时移除。展开和收起使用 320ms 的透明度与 `translateX(100%)` 位移，打开用 `--ai-chat-ease-out`（`cubic-bezier(0.23, 1, 0.32, 1)`）、收起用 `--ai-chat-ease-in`（`cubic-bezier(0.68, 0, 0.77, 0)`），与 `DESIGN.md` 第 6.2 节和设计原型一致；拖拽中和 `prefers-reduced-motion: reduce` 时不播放过渡。验收：4.2 的页头用例通过，并且 3.1 的计算被该组件调用。推荐模型：`composer-2.5`。
- [x] 4.5 [验证] `packages/ai-vue/src/components/ai-chat/AiChat.vue` - 只审核两套模板：模型触发器在输入区底部左侧，发送按钮仍是 `XSender` 内部按钮，页脚来源链接还在，没有正文 `[来源 N]` 解析。不改文件。不通过时退回 4.3。验收：审核结论写明通过或退回，相关测试命令仍通过。推荐模型：`grok-4.7-high`。
- [x] 4.6 [验证] `packages/ai-vue/src/components/ai-chat/AiChatFloatingButton.vue` - 只审核页头缺省不再出现「本地助手」、显式 `headerStatus` 仍显示、面板带 `role="region"`、宽度变量在打开时写入并在关闭时移除。不改文件。不通过时退回 4.4。验收：审核结论写明通过或退回，4.2 的页头用例仍通过。推荐模型：`grok-4.7-high`。

## 5. 主体任务：文档站并排

> 模型：5.2、5.4、5.5 用低。5.1、5.3、5.6、5.7 用中。5.8 用高，确认注意力实现没有被改。

- [x] 5.1 [修改] `packages/ai-vitepress-plugins/src/tests/use-knowledge-chat.test.ts` - 为 `modelsLoading` 增加用例：请求未完成且列表为空时为真，列表返回后为假，失败时为假并保留 `modelsError`。验收：该用例在 5.2 完成后通过。推荐模型：`composer-2.5`。
- [x] 5.2 [修改] `packages/ai-vitepress-plugins/src/client/composables/useKnowledgeChat.ts` - 在 `loadModels` 期间维护 `modelsLoading` 并随现有返回值导出。不改 `/v1/models` 的请求路径，不改 `headerStatus` 的「连接异常 / 本地助手」计算，文档站是否显示它由壳组件决定。验收：`pnpm --filter @ruan-cat-drill-doc/ai-vitepress-plugins exec vitest run src/tests/use-knowledge-chat.test.ts` 通过。推荐模型：`composer-2.5-fast`。
- [x] 5.3 [新增] `packages/ai-vitepress-plugins/src/tests/ai-chat-vitepress-shell.test.ts` - 断言壳把 `headerTitle` 设为「文档助手」、不把 `headerStatus` 传给浮钮、`exampleQuestions` 为「这一页在讲什么」「把步骤列成清单」「这个配置有什么风险」、`variant` 仍是 `no-shadow`，并传入 `modelsLoading`。验收：该文件在 5.4 完成后通过。推荐模型：`composer-2.5`。
- [x] 5.4 [修改] `packages/ai-vitepress-plugins/src/client/components/AiChatVitePressShell.vue` - 按 5.3 的断言绑定属性。保留停止、清错、选模型、重试和通知三态插槽。不改 `useChatCompletionAttention` 的标题和通知正文。验收：`pnpm --filter @ruan-cat-drill-doc/ai-vitepress-plugins exec vitest run src/tests/ai-chat-vitepress-shell.test.ts` 通过。推荐模型：`composer-2.5-fast`。
- [x] 5.5 [修改] `packages/ai-vitepress-plugins/src/client/style.css` - 在浅色桥接里写与 1.3 相同的四个尺寸变量，不改已有的表面色、文字色和 `#3b82f6`。验收：该文件同时含这四个变量和现有的 `--ai-chat-primary-color`。推荐模型：`composer-2.5-fast`。
- [x] 5.6 [修改] `docs/.vitepress/theme/style.css` - 当 `--ai-chat-dock-width` 存在时，给 VitePress 文档内容列增加等量的右侧留白，使文档列变窄且仍可滚动。不改导航。验收：本地构建两个包并打开文档站后，打开助手时内容列的右内边距等于该变量；关闭后留白消失。证据写入 7.1 的文件。推荐模型：`composer-2.5`。
- [x] 5.7 [验证] `docs/.vitepress/theme/index.ts` - 确认仍在 `layout-bottom` 挂载 `AiChatVitePressShell`，没有替换 preset Layout。验收：该文件相对本变更开始时没有 Layout 重写；若 5.6 无法作用到内容列，先把原因写入 `agent-findings.md`，再只在这个文件增加留白所需的最小挂载，并回写本任务的验收说明。推荐模型：`composer-2.5`。

- [x] 5.8 [验证] `packages/ai-vitepress-plugins/src/client/composables/useChatCompletionAttention.ts` - 不修改该文件。运行 `pnpm --filter @ruan-cat-drill-doc/ai-vitepress-plugins exec vitest run src/tests/use-chat-completion-attention.test.ts`。验收：该源文件的 diff 为空，且测试退出码为 0。推荐模型：`grok-4.7-high`。

## 6. 主体任务：包级验证

> 模型：两条都用低。只跑命令并贴退出码，不改实现。

- [x] 6.1 [验证] `packages/ai-vue/package.json` - 运行 `pnpm --filter @ruan-cat-drill-doc/ai-vue run test` 与 `pnpm --filter @ruan-cat-drill-doc/ai-vue run typecheck`。验收：两条命令退出码都为 0。推荐模型：`composer-2.5-fast`。
- [x] 6.2 [验证] `packages/ai-vitepress-plugins/package.json` - 运行 `pnpm --filter @ruan-cat-drill-doc/ai-vitepress-plugins run test` 与 `pnpm --filter @ruan-cat-drill-doc/ai-vitepress-plugins run typecheck`。验收：两条命令退出码都为 0。推荐模型：`composer-2.5-fast`。

## 7. 主体任务：三环境浏览器与组件站

> 模型：四条都用高。构建和 `curl` 可以先由 `composer-2.5-fast` 跑完并把 URL、退出码留下；视口截图的判读必须由 `grok-4.7-high` 做，这一条的推荐模型按判读计。

- [x] 7.1 [新增] `openspec/changes/2026-11-27-ai-chat-dock-design/evidence/YYYY-MM-DD-dev-browser.md` - dev 环境证据。先构建 `@ruan-cat-drill-doc/ai-vue` 与 `@ruan-cat-drill-doc/ai-vitepress-plugins`，再启动 `pnpm --filter @ruan-cat-drill-doc/ai-rag-api dev` 与 `pnpm run docs:dev`。`curl -s -m 5` 记录 `http://127.0.0.1:8080/` 与本地 API 的响应。然后用独立 session 的 agent-browser 一次性完成：打开首页、打开助手、拖动宽度、打开模型菜单、用键盘关闭菜单。截图要能看出文档列变窄、页头只有「文档助手」、触发器在输入区底部左侧、回复通知控件与输入卡片左缘对齐。发送另记一条物理键盘记录。验收：证据文件同时有加载结果和视口结论。推荐模型：`grok-4.7-high`。
- [x] 7.2 [新增] `openspec/changes/2026-11-27-ai-chat-dock-design/evidence/YYYY-MM-DD-preview-browser.md` - 本地 preview 证据。运行 `pnpm run build` 与 `pnpm run docs:preview`，对命令打印的本地地址做 `curl`，并截图同一套面板关系。文件里写明这是本地生产构建，不是云端 Preview。验收：证据含构建命令、本地 URL、加载结果和视口结论。推荐模型：`grok-4.7-high`。
- [x] 7.3 [新增] `openspec/changes/2026-11-27-ai-chat-dock-design/evidence/YYYY-MM-DD-production-browser.md` - 生产证据。使用者明确要求推送后，`dev` 或 `main` 上的 `.github/workflows/docs-cloudflare-worker.yaml` 成功上传 Worker `small-alice-web-docs`，就可以执行。打开 `https://drill.ruan-cat.com/` 与 `https://small-alice-web.ruan-cat.com/`。未指定文章时用首页。记录分支、workflow 运行和提交 SHA。本地 `docs:preview` 不能用来勾选本任务。验收：两个域名都有加载结果和视口结论，且 SHA 等于该次成功部署的提交。推荐模型：`grok-4.7-high`。
- [x] 7.4 [新增] `openspec/changes/2026-11-27-ai-chat-dock-design/evidence/YYYY-MM-DD-ai-vue-doc.md` - 组件站回归。构建 `ai-vue` 后启动 `@ruan-cat-drill-doc/ai-vue-doc`，打开 `packages/ai-vue-doc/content/2.components/1.ai-chat.md` 对应页面。确认裸 `AiChat` 的模型触发器位置与空态标题跟规格一致。这个站点不代替 7.1 到 7.3。验收：证据含本地 URL 和一张视口结论。推荐模型：`grok-4.7-high`。

## 8. 收尾

> 模型：8.1、8.3、8.4 用低。8.2 用中，把风险写成可执行的发现。

- [x] 8.1 [验证] `openspec/changes/2026-11-27-ai-chat-dock-design/agent-progress.md` - 覆盖写当前快照：checkpoint、当前 task、状态、最近验证、阻塞、下一步、最多 3 个证据索引。验收：文件在 change 根目录，行数不超过 40。推荐模型：`composer-2.5-fast`。
- [x] 8.2 [验证] `openspec/changes/2026-11-27-ai-chat-dock-design/agent-findings.md` - 记录仍然有效的风险：dist 必须先构建、`dev` push 会更新线上同一个 Worker 且该次成功部署可以做生产验收、phase4 任务 2.6 已由本变更提前实现来源锚点（见第 9 节，不再重复）、phase4 任务 2.7 需在本变更的 `use-knowledge-chat.test.ts` 之后补 sources 断言。没有新发现时也保留这四条。验收：每条有结论、证据位置和状态。推荐模型：`composer-2.5`。
- [x] 8.3 [验证] `openspec/changes/2026-10-31-ai-rag-phase4/tasks.md` - 确认本变更没有改动 phase4 目录。验收：`git diff -- openspec/changes/2026-10-31-ai-rag-phase4` 为空。推荐模型：`composer-2.5-fast`。
- [x] 8.4 [验证] `openspec/changes/2026-11-27-ai-chat-dock-design/tasks.md` - 运行 `openspec validate 2026-11-27-ai-chat-dock-design --strict`。验收：退出码为 0，输出没有 ERROR。推荐模型：`composer-2.5-fast`。

## 9. 实施后补记：正文来源锚点

> 本节在 2026-11-30 文档腐烂度清理时回写。原第 0 节「不实现正文内引用锚点」和第 4.3 条「不新增正文 `[来源 N]` 解析」的禁令，与 11-29 的实际实现不符，现以本节为准。

- [x] 9.1 [新增] `packages/ai-vue/src/components/ai-chat/utils/source-anchor.ts` - 提交 `1a65ed7` 已实现 `renderSourceAnchors`：把回答中的 `[来源N]` 转成指向 `sources[N-1].sourceHref` 的 Markdown 链接，由既有 MarkdownRender 渲染成可点击锚点；N 越界、来源缺失或 `sourceHref` 为空时保留原标记。AiChat.vue 两套模板分支（约 270 行与 392 行）都调用该函数，页脚来源链接仍保留。验收：`packages/ai-vue/src/tests/source-anchor.test.ts` 覆盖该转换。
- [x] 9.2 [说明] `openspec/changes/2026-10-31-ai-rag-phase4/tasks.md` - 该锚点功能原属 phase4 任务 2.6，现由本变更提前实现。phase4 2.6 执行时应以本变更后的稳定模板为基线，避免重复实现；本变更不改 phase4 工件。
