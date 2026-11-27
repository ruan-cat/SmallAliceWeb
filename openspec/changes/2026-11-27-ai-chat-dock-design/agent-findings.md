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
- 状态：superseded
- 后续：生产 Worker 访问不了 Tailscale。见下一条。不要再把线上上游指回 `100.96.162.21`。

### 12. 生产对话等喜鹊公网域名

- 结论：`https://drill.ruan-cat.com/` 发消息得到「知识库服务尚未配置，请稍后再试。」Cloudflare 到不了 Tailscale 上的喜鹊。另一名独立子代理会把喜鹊做成公网域名。拿到域名和可访问的钥匙后再替换注册表与 Worker 密钥。`smallalice-web` 网关钥匙先保留，面板登录钥匙维持原钥匙。
- 证据：使用者 2026-11-28 在生产页的截图。本地 `127.0.0.1:4173` 走 Tailscale 仍然能回复。
- 状态：superseded
- 后续：公网地址已经写入注册表。见下一条。不要再把线上上游指回 `100.96.162.21`。

### 13. 喜鹊公网模型目录

- 结论：上游基址是 `https://magpie.ruan-cat.com/v1`。菜单向该地址的 `/v1/models` 取当前钥匙可见的模型，钥匙只留在服务端。dev 与 `http://localhost:4174/` 已用 `group/chat` 完成对话。生产要等这次提交的 Worker 部署。
- 证据：`packages/ai-rag-api/server/services/magpie-models.ts`。使用者 2026-11-28 在 dev 和 preview 的截图。
- 状态：active
- 后续：部署后在 `https://drill.ruan-cat.com/` 与 `https://small-alice-web.ruan-cat.com/` 复测对话。
