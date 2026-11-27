# 2026-11-27 文档助手面板发现

## 1. 条目

### 1. 高档模型 slug

- 结论：任务里的 `grok-4.7-xhigh` 不在当前可分配列表，高档步骤改为 `grok-4.7-high`。
- 证据：`tasks.md` 与 `design.md` 第 3.8 节已替换。
- 状态：resolved
- 后续：后续高档审核按 `grok-4.7-high` 派。

### 2. 通知控件类名尚未挂到模板

- 结论：`notification-control` 插槽已包上 `ai-chat__notification-control`。
- 证据：`AiChat.vue` 两套分支。
- 状态：resolved
- 后续：7.1 用视口确认左缘对齐。

### 3. phase4 同文件后做

- 结论：本变更不改 phase4。正文引用锚点留到 phase4 任务 2.6。phase4 任务 2.7 要等本变更的 `use-knowledge-chat.test.ts` 稳定后，再补 sources 断言。
- 证据：`tasks.md` 第 0 节与 4.3。`git diff -- openspec/changes/2026-10-31-ai-rag-phase4` 为空。
- 状态：active
- 后续：本变更模板稳定后再做 2.6 与 2.7。

### 4. dev 推送即线上

- 结论：`dev` 的文档站 workflow 成功就更新线上 Worker，且按用户口径可做生产验收。
- 证据：`tasks.md` 7.3。
- 状态：active
- 后续：用户授权了实施，没有授权推送。7.3 仍要等明确推送。

### 5. 文档站读 dist

- 结论：浏览器验收前必须先构建 `ai-vue` 与 `ai-vitepress-plugins`。
- 证据：`tasks.md` 7.1。
- 状态：active
- 后续：本轮已经构建。再改这两个包的源码后要重新构建，文档站才会读到。

### 6. 插件包类型检查

- 结论：假 `fetch` 已改成真实 `Response`，`getPageContext` 在被赋成 `undefined` 之后用类型收窄再调用。`vue-tsc --noEmit` 退出码 0，vitest 77 通过。
- 证据：本次 `pnpm --filter @ruan-cat-drill-doc/ai-vitepress-plugins run typecheck` 与 `run test`。
- 状态：resolved
- 后续：6.2 已勾选。

### 7. 文档列留白

- 结论：`.VPContent` 单类选择器压不过 Teek 的 `.VPContent.has-sidebar[data-v]`。变量未设置时，不带后备值的 `var()` 会把 `padding-right` 算成初始值 0。现行规则只在根节点写着该变量时生效。
- 证据：`docs/.vitepress/theme/style.css`。打开时右内边距与变量同为 488px，关闭后回到 240px，变量被移除。
- 状态：resolved
- 后续：5.6 与 5.7 已勾选。7.1 仍缺物理键盘发送。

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
- 状态：active
- 后续：生产环境变量里的钥匙用喜鹊网关钥匙，地址不要改回本机转发。13425 转发不再被注册表使用。
