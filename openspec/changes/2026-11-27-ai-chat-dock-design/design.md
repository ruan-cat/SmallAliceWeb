## 1. Context

见 `proposal.md` 的 Why。当前文档站在 `docs/.vitepress/theme/index.ts` 的 `layout-bottom` 挂载 `AiChatVitePressShell`。壳组件把 `variant` 设为 `no-shadow`，并把 `useKnowledgeChat` 的模型、消息和错误交给 `AiChatFloatingButton`。`AiChat.vue` 有两套模板分支（约 314 行与 439 行），模型选择都是 `XSender` 上方的 `el-segmented`。`models` 为空且没有 `modelsError` 时选择器不渲染；目录失败时错误条在输入区而不是菜单里。页头缺省文案在 `AiChatFloatingButton.vue` 用 `headerStatus ?? "本地助手"` 显示。

`packages/ai-vue` 与 `packages/ai-vitepress-plugins` 的 `exports` 指向 `dist`。文档站 dev 读到的是已构建产物。`IkpTheme` 只有 `colors`、`fontFamily`、`fontSize`、`zIndex` 四类。圆角和密度不随品牌色派生。样式在 `styles/index.scss` 与 `styles/shadow-scoped.ts` 各有一份。

`openspec/changes/2026-10-31-ai-rag-phase4` 的任务 2.6 会改 `AiChat.vue` 与 `AiChatVitePressShell.vue`，改的是答案正文里的引用锚点；该锚点已由本变更提交 `1a65ed7` 提前实现（见 `tasks.md` 第 9 节），2.6 后续以稳定模板为基线避免重复。页脚来源链接已经存在。仓库没有 Playwright，也没有独立的云端 Preview。`.github/workflows/docs-cloudflare-worker.yaml` 在 `dev` 与 `main` 的 push 上都会把文档站 `wrangler deploy` 到同一个 Worker `small-alice-web-docs`。

## 2. Goals / Non-Goals

### 2.1 Goals

- 用可测试的组件行为实现 `specs/ai-rag/chat-ui/spec.md` 新增的七条需求。
- 把模型菜单做成受控组件：候选、当前项、错误和重试仍由 `useKnowledgeChat` 提供，`ai-vue` 不发请求。
- 让文档站浅色路径与包内深色 fallback 共用同一套尺寸变量。
- 把实现拆成能够单独提交、单独跑包测试的文件切片。

### 2.2 Non-Goals

- 正文内引用锚点原属 phase4 任务 2.6，但 11-29 的提交 `1a65ed7` 已在本变更内提前实现（见 `tasks.md` 第 9 节）；phase4 2.6 后续以稳定模板为基线避免重复。不改 `packages/ai-rag-api` 与 `packages/ai-rag-core`。
- 不把文档站改成 `container-with-shadow`。
- 不扩展 `IkpTheme`，不改 `flattenThemeToCssVars`。
- 不重写 VitePress preset 的 Layout。
- 不新增云端 Preview 项目，不安装 Playwright，不在本变更里执行部署。

## 3. Decisions

### 3.1 用宽度变量把文档列挤窄

`AiChatFloatingButton` 在面板打开时向文档根节点写入 `--ai-chat-dock-width`，关闭时移除。`docs/.vitepress/theme/style.css` 用这个变量给文档内容留出右侧空位。面板本身用固定在右侧的整高区域，左缘是分隔条。壳组件不保存宽度数字。

这样文档列仍由 VitePress 滚动，面板不进入 `aria-modal`。另一条路是替换 preset Layout 为自定义 flex 工作区。那会把主题外壳卷进本变更，和规格里「不改文档站导航外壳」冲突，所以不采用。

### 3.2 模型菜单是新组件，数据流保持受控

新增 `packages/ai-vue/src/components/ai-chat/parts/AiModelSelect.vue`。它接收分组后的候选、当前 id、pending 行、错误文案，并向外发出选择与重试。`AiChat.vue` 两套模板分支都去掉 `el-segmented`。输入区仍是 `XSender`，发送按钮仍是它内部那一颗。模型触发器优先放进 `XSender` 已有插槽；库没有可用插槽时，用样式把触发器放在输入卡片底部左侧，让发送按钮留在右侧。禁止自绘第二颗发送按钮。`select-model` 与 `retry-models` 的事件名保持不变。

没有候选且没有错误时不渲染触发器，与现在的 mock 模式一致。只有错误时仍渲染触发器，打开后菜单里是错误条和重试。回复进行中不禁用菜单，选择从下一条消息生效，与 `AiChat.vue` 现有注释一致。

搜索、键盘和焦点回收放在这个新组件里，用 vitest 驱动，不把 DOM 逻辑写进 `useKnowledgeChat`。

### 3.3 尺寸变量写在样式里

在 `index.scss` 定义 `--ai-chat-radius-panel: 16px`、`--ai-chat-radius-menu: 12px`、`--ai-chat-radius-control: 8px`、`--ai-chat-model-trigger-height: 28px`。同一份样式写用户消息的右对齐、抬升表面和边框，以及助手消息默认气泡外盒的覆盖。触发器的 13px/20px 和选项最小高度 34px 写在模型菜单组件上。文档站 `client/style.css` 写同一组尺寸变量，保证浅色路径覆盖包内 fallback。`shadow-scoped.ts` 同步这些规则，避免 Shadow 变体以后被单独拉走。

不把这些键放进 `default-theme.ts`。该文件的类型装不下一组与品牌色无关的尺寸，扩展类型会碰到所有主题测试。

### 3.4 页头缺省状态行改为显式传入才显示

`AiChatFloatingButton.vue` 只在 `headerStatus` 为非空字符串时渲染状态行。`AiChatVitePressShell.vue` 停止传入「本地助手」。需要状态文案的宿主改为显式传入。这是 proposal 里标出的 BREAKING。

### 3.5 与 phase4 的文件交集按顺序避开

本变更可以改 `AiChat.vue` 的布局、模型区和气泡外观，并保留页脚来源链接。正文 `[来源 N]` 解析原计划留给 phase4 任务 2.6，但 11-29 的提交 `1a65ed7` 已在本变更内提前实现 `renderSourceAnchors`（见 `tasks.md` 第 9 节），两套模板分支都已接入。phase4 任务 2.6 应以本变更后的稳定模板为基线，避免重复实现，不再另做锚点。phase4 任务 2.7 也会改 `packages/ai-vitepress-plugins/src/tests/use-knowledge-chat.test.ts`。本变更的 5.1 只追加 `modelsLoading` 用例，不改 phase4 要覆盖的 sources 断言。phase4 执行到 2.7 时在本变更之后的文件上补测试，不反向改本变更的规格。本变更不编辑 phase4 的 `tasks.md`、`design.md` 或 specs。`useChatCompletionAttention` 的标题、通知条件和点击回焦保持现有合同，本变更不改它的实现。

### 3.6 分组与加载占位不改模型接口

`GET /v1/models` 现在返回扁平的 `id`、`label`、`model`。本变更不改 `packages/ai-rag-api/server/routes/v1/models.get.ts`。`AiChatModelOption` 增加可选 `group`。没有 `group` 时菜单用一个标题「模型」包住全部候选，仍然是单层菜单。`useKnowledgeChat` 增加 `modelsLoading`：请求未完成且列表为空时，菜单里有一条不可选的占位行。列表已有候选时刷新不把现有行换成占位。

### 3.7 三套浏览器环境的定义

|    环境    |                                  含义                                  |                                                                                                               入口                                                                                                               |
| :--------: | :--------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
|    dev     |          源码联调。先构建两个包的 dist，再起文档站与本地 API           | `pnpm --filter @ruan-cat-drill-doc/ai-vue run build`，`pnpm --filter @ruan-cat-drill-doc/ai-vitepress-plugins run build`，`pnpm --filter @ruan-cat-drill-doc/ai-rag-api dev`，`pnpm run docs:dev`，页面 `http://127.0.0.1:8080/` |
|  preview   |              本地生产构建的静态预览。仓库没有云端 Preview              |                                                                           `pnpm run build` 后 `pnpm run docs:preview`，URL 以该命令打印的本地地址为准                                                                            |
| production | `dev` 或 `main` 的文档站 workflow 成功上传同一个 Worker 之后的线上页面 |                                                                             `https://drill.ruan-cat.com/` 与 `https://small-alice-web.ruan-cat.com/`                                                                             |

`packages/ai-vue-doc` 是另一套 Nuxt 组件站。它用来看裸 `AiChat` 是否跟着样式走，不计入上述三环境，也不代替文档站验收。

发送链路的最终判断沿用 2026-11-02 的约束：先由人用物理键盘打字，再读 `senderState.isEmpty` 与按钮 `disabled`。合成输入不能单独证明发送按钮可用。agent-browser 必须在同一次 batch 里完成打开、操作和取证。视口截图才算布局通过，资源加载计数只算加载通过。

### 3.8 执行模型按步骤分配

目的是把 Cursor 订阅额度花在会判错的步骤上。三档只使用这三个 slug：

| 档  |        模型         |                                 用来做                                 |
| :-: | :-----------------: | :--------------------------------------------------------------------: |
| 低  | `composer-2.5-fast` |        抄变量、改一句文案、按已有测试补实现、跑命令、写进度快照        |
| 中  |   `composer-2.5`    |  按失败测试实现组件、改现有测试选择器、接入模板、选择文档列留白选择器  |
| 高  |   `grok-4.7-high`   | 把规格写成第一份测试、审核双模板和页头、判断注意力合同、浏览器视口判读 |

低模型在同一任务上失败两次就停，把测试输出交给高模型看。高模型只指出要改的断言或选择器，不把整份实现重写一遍。每条任务的模型写在 `tasks.md` 该条末尾。审核任务不产生提交。

## 4. Risks / Trade-offs

- 文档站读 dist，src 改完页面不变。缓解：dev 与 preview 验收步骤里把两个包的 build 放在 `docs:dev` / `docs:preview` 之前，证据里记录构建命令。
- `dev` 分支 push 会部署同一个文档站 Worker，本地 preview 挡不住线上变化。缓解：实现提交留在本地，直到使用者明确要求推送。使用者确认 `dev` 的文档站 workflow 成功后，这次部署就可以做生产浏览器验收；证据要写明分支、提交 SHA 和 workflow 运行。
- `AiChat.vue` 与 phase4 任务 2.6 会改同一模板。缓解：正文引用解析已由本变更提交 `1a65ed7` 提前实现（见 `tasks.md` 第 9 节），phase4 2.6 以稳定模板为基线、不重复实现；说明写进两个 change 的执行者都要看的设计节。
- `ms4-model-picker.test.ts` 与 `ai-chat.test.ts` 现在查找 `.ai-chat__model-picker` 和 `el-segmented`。缓解：这些测试跟着新菜单改，不能删掉「无候选不渲染」和「错误可重试」的断言。
- 宽度动画可能违反减少动态偏好。缓解：规格要求 `prefers-reduced-motion: reduce` 时宽度立即到位，测试覆盖该媒体查询。
- 空内容发送若改成自绘按钮，会再次出现 Shadow 与合成输入的假信号。缓解：发送控件继续交给 `XSender`，任务禁止第二颗发送按钮。
- 生产验收若只 curl 首页，会漏掉面板几何。缓解：每个环境分开记录加载证据和视口证据。

## 5. Migration Plan

实现顺序跟 `tasks.md`：先模型菜单与尺寸变量，再接入 `AiChat`，再改文档站壳和主题留白，然后包测试，最后三环境浏览器。回滚时还原上述文件即可，没有数据迁移。页头 BREAKING 的迁移方式是：需要状态行的宿主传入 `headerStatus`。

部署不在本变更的执行权限里。线上页面在使用者明确要求推送后，由 `dev` 或 `main` 的文档站 workflow 上传同一个 Worker。`dev` 上的成功部署即可进入生产浏览器验收。

### 5.1 提交切片

只在使用者明确要求提交时执行。不把工作区里已有的 `prompts/` 改动放进这些提交。类型和拆分按 `git-commit` 技能：测试与实现分开，包与包分开，页头行为变化单独使用破坏性提交。

| 顺序 |                            提交信息                             |                                                           范围                                                           |                             提交前校验                             |
| :--: | :-------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------: |
|  1   |          `📃 docs(openspec): 登记文档助手并排面板变更`          |                              本 change 的 `proposal.md`、`design.md`、`specs/`、`tasks.md`                               |    `openspec validate 2026-11-27-ai-chat-dock-design --strict`     |
|  2   |       `🧪 test(ai-vue): 覆盖模型菜单的搜索键盘与错误重试`       |                                   `packages/ai-vue/src/tests/ai-model-select.test.ts`                                    |                             该文件先红                             |
|  3   |        `✨ feat(ai-vue): 增加模型分组菜单与圆角密度变量`        |                        `parts/AiModelSelect.vue`、`styles/index.scss`、`styles/shadow-scoped.ts`                         |        `pnpm --filter @ruan-cat-drill-doc/ai-vue run test`         |
|  4   |          `🧪 test(ai-vue): 覆盖空态标题与面板宽度计算`          |                              `ai-chat-example-questions.test.ts`、`use-dock-resize.test.ts`                              |                             新用例先红                             |
|  5   |          `✨ feat(ai-vue): 实现空态标题与面板宽度计算`          |                               `AiChatExampleQuestions.vue`、`composables/useDockResize.ts`                               |                           上一条测试转绿                           |
|  6   |           `🧪 test(ai-vue): 改写模型选择器与页头断言`           |                                      `ms4-model-picker.test.ts`、`ai-chat.test.ts`                                       |                          断言先反映新 DOM                          |
|  7   |             `✨ feat(ai-vue): 把模型选择放进输入区`             |                                                  `AiChat.vue` 两套分支                                                   |                        模型选择相关测试通过                        |
|  8   |        `✨ feat(ai-vue)!: 取消缺省状态行并接上宽度拖拽`         |                                          `types.ts`、`AiChatFloatingButton.vue`                                          | 页头用例通过。正文写明 `BREAKING CHANGE`：缺省不再显示「本地助手」 |
|  9   | `🧪 test(ai-vitepress-plugins): 覆盖模型加载占位与文档站壳绑定` |                             `use-knowledge-chat.test.ts`、`ai-chat-vitepress-shell.test.ts`                              |                              用例先红                              |
|  10  |  `✨ feat(ai-vitepress-plugins): 导出模型加载占位并改文档站壳`  |                          `useKnowledgeChat.ts`、`AiChatVitePressShell.vue`、`client/style.css`                           |                        该包 `pnpm run test`                        |
|  11  |            `✨ feat(docs): 为并排助手留出文档列宽度`            | `docs/.vitepress/theme/style.css`。只有 5.7 证明留白失败时，才把 `docs/.vitepress/theme/index.ts` 的最小挂载放进这一提交 |               构建两个包后，`docs:dev` 里文档列变窄                |

浏览器证据文件在三环境任务完成后再考虑是否提交，不提前空提交。

### 5.2 浏览器验收顺序

1. 包测试绿了之后，按第 3.7 节启动 dev。`curl -s -m 5` 确认 `http://127.0.0.1:8080/` 与本地 API 有响应，再用隔离 session 的 agent-browser 做一次 batch：打开首页、点开助手、拖宽度、打开模型菜单、用键盘关闭菜单。截图必须能看出文档列变窄、页头只有「文档助手」、触发器在输入底栏左侧，以及回复通知控件与输入卡片左缘对齐。
2. 发送一条消息之前，先在本机用物理键盘输入。探针只看输入组件的空状态和发送按钮的 `disabled`。这一步记录为人机协作，自动化点击不能代替。
3. preview 使用本地 `pnpm run build` 与 `pnpm run docs:preview`。构建产物里的 API 基址按当时环境变量解释；本地 preview 用来确认生产构建的布局，不把它写成云端 Preview 通过。
4. production 在 `dev` 或 `main` 的文档站 workflow 成功之后打开两个正式域名。加载用响应头，布局用同一视口的截图。证据写明分支、提交 SHA 和 workflow 运行。本地 `docs:preview` 不能代替这次线上验收。

## 6. Open Questions

- 生产视口若要钉在某一篇具体文章上，URL 由执行当次的使用者给定。未给定时两个正式域名的首页就是验收页。这不改变任务划分。
