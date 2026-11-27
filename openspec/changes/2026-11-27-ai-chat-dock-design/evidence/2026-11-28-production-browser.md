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
