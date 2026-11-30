# 2026-11-27 文档助手面板发现

## 1. 条目

### 1. 高档模型 slug

- 结论：任务里的 `grok-4.7-xhigh` 不在当前可分配列表，高档步骤改为 `grok-4.7-high`。
- 证据：`tasks.md` 与 `design.md` 第 3.8 节已替换。
- 状态：resolved
- 后续：后续高档审核按 `grok-4.7-high` 派。

### 2. 通知控件类名已挂到模板

- 结论：`notification-control` 插槽已包上 `ai-chat__notification-control`。
- 证据：`AiChat.vue` 两套分支。
- 状态：resolved
- 后续：7.1 用视口确认左缘对齐。

### 3. phase4 同文件后做

- 结论：本变更不改 phase4 工件。正文引用锚点原留 phase4 任务 2.6，但已由本变更的提交 `1a65ed7` 提前实现（见第 15 条与 `tasks.md` 第 9 节）；2.6 后续以本变更后的稳定模板为基线，避免重复。phase4 任务 2.7 要等本变更的 `use-knowledge-chat.test.ts` 稳定后，再补 sources 断言。
- 证据：`tasks.md` 第 0 节、4.3 与第 9 节。`git diff -- openspec/changes/2026-10-31-ai-rag-phase4` 为空。
- 状态：active
- 后续：2.6 不再重复实现锚点；2.7 仍待本变更模板稳定后补 sources 断言。

### 4. dev 推送即线上

- 结论：`dev` 的文档站 workflow 成功就更新线上 Worker，且按用户口径可做生产验收。2026-11-28 已实际推送 `dev` 并由 workflow 46039806924 部署成功（见 `evidence/2026-11-28-production-browser.md`）。
- 证据：`tasks.md` 7.3；生产证据里的分支、workflow 与提交 SHA。
- 状态：active
- 后续：部署已发生；但该部署的 SHA `83b1e27` 早于公网喜鹊切换，生产对话未在新上游下复验。见第 13 条。

### 5. 文档站读 dist

- 结论：浏览器验收前必须先构建 `ai-vue` 与 `ai-vitepress-plugins`。
- 证据：`tasks.md` 7.1。
- 状态：active
- 后续：本轮已经构建。再改这两个包的源码后要重新构建，文档站才会读到。

### 6. 插件包主题桥接测试断言（已修复）

- 结论：假 `fetch` 已改成真实 `Response`，`getPageContext` 在被赋成 `undefined` 之后用类型收窄再调用。`theme-style.test.ts` 的两条断言原本用 `toContain("var(--tk-theme-color")` 连续子串匹配 CSS，而 `client/style.css:15-18,21-24` 是多行 `var(\n --tk-…` 写法，导致 2 个用例从写下那天起就一直失败（75 passed / 2 failed）。断言由 18e4534（2026-10-31）写入、多行 var 由 1f4ea03（2026-09-27）写入，与本变更无关。
- 证据：2026-11-30 复核时实跑 `run test` 退出码 1。同日按用户决定修正断言写法，`theme-style.test.ts:41-49` 改用允许折行的正则 `referencesVariable()`（`var\(\s*--tk-…`）；修正后定向测试 8/8 通过、包级 `run test` 退出码 0（77/77），`run typecheck` 退出码 0。
- 状态：resolved
- 后续：6.2 的两条验收命令现在都退出码 0。CSS 源文件未改；该修复只动测试断言，Functionality（配色桥接）本来就正常。

### 7. 文档列留白

- 结论：`.VPContent` 单类选择器压不过 Teek 的 `.VPContent.has-sidebar[data-v]`。现行规则用 `html[style*="--ai-chat-dock-width"] .VPContent` 与 `.VPContent.has-sidebar` 提高特异性，压过主题；`html[data-ai-chat-dock-closing]` 与 `html[data-ai-chat-dock-resizing]` 分别负责收起过渡和拖拽时关过渡。变量未设置时，不带后备值的 `var()` 会把 `margin-right` 算成初始值 0，收起后留白消失。
- 证据：`docs/.vitepress/theme/style.css:173-191` 用 `margin-right: calc(var(--ai-chat-dock-width) + 28px)`（不是 `padding-right`，也不是「右内边距等于该变量」——早期证据里的 padding 描述已过时）；`:230-273` 定义开合/拖拽/减少动态的过渡。
- 状态：resolved
- 后续：5.6 与 5.7 已勾选。7.1 证据里的 padding-right 数值是早期实现，现以 margin-right 为准。

### 8. 面板不是整高，分隔条没有尺寸

- 结论：打开后的 dock 原先仍是右下角浮卡，分隔条宽高为 0，指针拖不到。已按原型补 8px 命中区和贴右整高。800px 视口里面板高 911px，向左拖 80px 后变量与右内边距同为 584px。
- 证据：`packages/ai-vue/src/styles/index.scss`，截图 `2026-11-27-dev-browser-dock.png`。
- 状态：resolved
- 后续：文档页的 `/v1/models` 仍打到 8080，返回 404。Nitro 在 `[::1]:3000` 返回 200。不改 API 路由。

### 9. 根构建被组件站预渲染拦住

- 结论：第二次 `pnpm run build` 为 9/9 成功。第一次失败的预渲染没有复现。
- 证据：构建日志退出码 0，`Tasks: 9 successful, 9 total`。
- 状态：resolved
- 后续：7.2 按这次成功构建和随后的本地预览勾选。

### 10. 文档站模型 404

- 结论：`localhost:3000` 的 IPv4 是 VS Code 预览。Nitro 只听在 `[::1]:3000`。开发代理已改到这个地址。
- 证据：`docs/.vitepress/config.mts`。`curl http://127.0.0.1:8080/v1/models` 返回 200，两条模型。
- 状态：resolved
- 后续：3000 的 IPv4 被占用时，不要把代理改回 `http://localhost:3000`。

### 11. 本地只直连喜鹊 group/chat

- 结论：本地和后续生产都走 Tailscale 上的喜鹊页面端口 `http://100.96.162.21:3430/v1`，模型是 `group/super`。网关本体仍听 `127.0.0.1:3425`，局域网共享打开后，这个 Tailscale 地址才接受网关钥匙。
- 证据：`packages/ai-rag-api/src/llm-config.ts`。直连该地址的 `group/super` 返回 200，正文是 `ok`。
- 状态：superseded
- 后续：生产 Worker 访问不了 Tailscale。见下一条。不要再把线上上游指回 `100.96.162.21`。

### 12. 生产对话等喜鹊公网域名

- 结论：`https://drill.ruan-cat.com/` 发消息得到「知识库服务尚未配置，请稍后再试。」Cloudflare 到不了 Tailscale 上的喜鹊。另一名独立子代理会把喜鹊做成公网域名。拿到域名和可访问的钥匙后再替换注册表与 Worker 密钥。`smallalice-web` 网关钥匙先保留，面板登录钥匙维持原钥匙。
- 证据：使用者 2026-11-28 在生产页的截图。本地 `127.0.0.1:4173` 走 Tailscale 仍然能回复。
- 状态：superseded
- 后续：公网地址已经写入注册表。见下一条。不要再把线上上游指回 `100.96.162.21`。

### 13. 喜鹊公网模型目录

- 结论：上游基址是 `https://magpie.ruan-cat.com/v1`。菜单向该地址的 `/v1/models` 取当前钥匙可见的模型，钥匙只留在服务端。dev 与 `http://localhost:4174/` 已用 `group/chat` 完成对话；2026-11-30 两个生产域名也已用 `group/super` 实测对话成功。
- 证据：`packages/ai-rag-api/server/services/magpie-models.ts`；`evidence/2026-11-28-production-browser.md` 第 5 节（公网切换后两域名浏览器复验，含回复文本与截图路径）。
- 状态：resolved
- 后续：7.3 字面验收与当前生产实现都已闭环。此前"公网切换后未复验"的标注是文档过时，已由 2026-11-30 浏览器实测取代；agent-browser daemon 本轮 10060 超时，按技能三岔口改走 Chrome DevTools CDP 兜底，属工具路径差异，不影响验收结论。

### 14. 模型选中项底色与空断言（未修复，仅记录）

- 结论：spec Req 5「选中项无底色高亮」在当前实现下不成立。`AiModelSelect.vue:66` 打开菜单时把 `activeId` 初始化为 `selectedId`，`:180` 给同一行同时打 `data-active="true"` 与 `aria-selected="true"`；`index.scss:934-940` 给 `[data-active="true"]` 加 6% 底色，而透明覆盖恰好是 `:not([data-active="true"])`，选中行被排除。测试 `ai-model-select.test.ts:110` 断言的 `data-highlight` 是组件从不产出的属性，恒为真，掩盖了该违背。
- 证据：`packages/ai-vue/src/components/ai-chat/parts/AiModelSelect.vue:66,180`；`packages/ai-vue/src/styles/index.scss:934-940`；`packages/ai-vue/src/tests/ai-model-select.test.ts:103-111`；spec Req 5 行 94、116-118。
- 状态：active
- 后续：这是代码 bug，不是文档过时。用户 2026-11-30 决定本次为纯文档任务，不改代码，仅如实记录。修复方向：去掉 `data-active` 的底色规则或让选中行不加 `data-active`，并把空断言换成对 `data-active`/计算背景的真实断言。

### 15. 正文来源锚点已提前实现

- 结论：提交 `1a65ed7` 已在本变更内实现正文 `[来源 N]` 可点击锚点（`renderSourceAnchors` + 6 个测试 + 改 `AiChat.vue` 两套分支），原 tasks.md 第 0 节与 4.3 条「不实现正文内引用锚点」的禁令已作废，见 `tasks.md` 第 9 节。
- 证据：`packages/ai-vue/src/components/ai-chat/utils/source-anchor.ts`；`AiChat.vue:19,270,392`；`packages/ai-vue/src/tests/source-anchor.test.ts`（7 个用例）。
- 状态：resolved
- 后续：已回写 `proposal.md`、`design.md`、`tasks.md`。phase4 任务 2.6 以本变更后的稳定模板为基线，避免重复实现。
