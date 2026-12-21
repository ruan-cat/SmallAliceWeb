# 2026-11-28 生产浏览器证据

## 1. 部署

分支 `dev`。提交 `83b1e27b9eb7939583119c8d4598f71b8a7cf169`。

文档站工作流 [46039806924](https://github.com/ruan-cat/SmallAliceWeb/actions/runs/46039806924) 成功，构建并上传用时 5 分 40 秒。API 工作流 [46039806782](https://github.com/ruan-cat/SmallAliceWeb/actions/runs/46039806782) 也成功。两次的 `headSha` 都是上面的提交。

## 2. 加载

|                  域名                   | HTTP |
| :-------------------------------------: | :--: |
|      `https://drill.ruan-cat.com/`      | 200  |
| `https://small-alice-web.ruan-cat.com/` | 200  |

## 3. 视口

两个域名都打开了右侧面板。页头是「文档助手」，触发器是「喜鹊」。面板宽 440px，贴右，`--ai-chat-dock-width` 与 `.VPContent` 右内边距都是 440px。

线上对话是否能从 Cloudflare 访问 Tailscale 上的喜鹊，这次没有发消息验证。

## 4. 生产对话

使用者在 `https://drill.ruan-cat.com/` 发出「nihao?」「你好?」后，面板显示「知识库服务尚未配置，请稍后再试。」结论是 Cloudflare 到不了 Tailscale 上的喜鹊。公网域名和钥匙由使用者稍后提供，再替换并重测 dev、preview、生产。

## 5. 2026-11-30 公网切换后生产复验（已通过）

> 本节取代第 4 节"公网域名稍后重测"的待办状态，并取代此前"公网切换后未复验"的旧标注。公网喜鹊上游（`be370a0` 等，`https://magpie.ruan-cat.com/v1`）已上线，本节为切换后的真实生产浏览器复验。

- 工具：Chrome DevTools MCP（agent-browser daemon 本轮出现 10060 连接超时，按 `use-agent-browser` 技能的三岔口分流改用 CDP 兜底）。视口桌面、隔离上下文，逐键真实键盘输入并回车发送。
- 加载：`curl -s -m 8` 两域名均 HTTP 200（0.70s / 0.68s）；两页标题加载后均为「小爱丽丝官网」。
- **drill.ruan-cat.com**：打开助手后模型触发器为 `group/super`（公网喜鹊上游），页头仅「文档助手」，空输入时发送按钮 disabled。逐键输入「你好，请回复一句话确认对话正常」→ 按钮由 disabled 变为可点击（证明空内容禁用与输入同步正常）→ 回车发送 → 收到助手回复「**对话正常，我已收到你的消息。**」并附 5 条站内参考资料链接。页面标题自动变为「AI 回复已完成｜小爱丽丝官网」，回复后输入框清空、按钮恢复 disabled。截图：`C:\Users\pc\AppData\Local\Temp\prod-magpie-drill-success.png`。
- **small-alice-web.ruan-cat.com**：同样打开助手（触发器 `group/super`），逐键输入「你好，确认第二个域名对话正常」→ 按钮启用 → 回车 → 收到助手回复「你好。根据现有资料无法回答，也无法确认"第二个域名对话是否正常"……」并附来源链接，标题同样变为「AI 回复已完成｜小爱丽丝官网」。该回复是模型按知识库内容做出的正常拒答，证明链路通达而非服务未配置。截图：`C:\Users\pc\AppData\Local\Temp\prod-magpie-smallalice-success.png`。
- 结论：7.3 在"当次部署 SHA = 83b1e27" 口径上成立；公网切换后的**当前生产实现也已实测能对话**，原"未复验"标注作废。线上部署的后续提交包括 `d47e7aa`（公网预览记录）、`0afe756`、`9579698`（本工件归档）等，由 GitHub Actions 上传同一 Worker `small-alice-web-docs`。本轮浏览器实测发生在 2026-11-30，HEAD 为 `f95b4e9`（含并发会话的 ai-rag-api 改动，与本 UI 变更无关）。
