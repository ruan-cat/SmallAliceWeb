# SmallAliceWeb 项目操作细则

## 元素指认与浏览器

1. 用户从 [元素拾取器](../../docs/public/element-picker.js)（bookmarklet 或 dev 注入）粘贴引用卡时，先解析 `selector`，失效则重新抓快照并匹配 `fallbackPath`。`sourceHint` 仅作源码线索，须对照真实组件。
2. 用 Chrome DevTools MCP 或 `agent-browser` 检查 computed style、box model 和 console，与引用卡交叉验证。先定修复范围，改后按 common 仓库 `docs/plan` 的一期验证闭环复查差异。第三方 `elx-*` 只由本仓包装或覆盖样式。
3. 本地页面先用 `curl -s -m 5 http://127.0.0.1:PORT/` 探活，冷启动用 `wait --load networkidle`。开始前用 `agent-browser --version` 核对 ≥ 0.41.0，优先借现成 Chrome（`--executable-path`、`--auto-connect`、`--profile` 或已缓存版本）。
4. 并发使用独立 `--session` 或 `AGENT_BROWSER_NAMESPACE`。MCP 全线超时时，先读本人会话 pid/port 并核对监听进程，再用 `agent-browser --help`、`agent-browser get url` 区分 CLI 与 daemon；仍失败才起独立端口的 Chrome，通过 Node WebSocket 或 `--cdp` 接管。禁止反复重试已失效的 MCP 或杀共享 daemon。细节见 [浏览器故障复盘](../../reports/2026-10-31-agent-browser-mcp-error/2026-10-31-agent-browser-mcp-error.md)。

## 本地环境重建

1. 已有 `.env.local` 继续使用。缺失时从 [公开键名模板](../../.env.example) 复制，真实值只保存在忽略的 `.env.local`。Windows 仅用官方 `neon`；先确认用户授权、安装及认证。数据库实际名称用 `neon databases list --project-id patient-cloud-43432277` 核实。
2. 用 `neon connection-string` 生成连接串，无 `--pooled` 的值写入 `POSTGRES_URL_NON_POOLING`（Drizzle migration 用）及 `NITRO_SYNC_DATABASE_URL`，带 `--pooled` 的值写入 `NITRO_DATABASE_URL`。输出只定向写入本地文件，不记录到终端、提交、报告或对话。
3. `NITRO_ANTHROPIC_API_KEY`、`NITRO_OPENAI_API_KEY`、`NITRO_CLOUDFLARE_API_TOKEN` 从对应控制台补齐；GitHub 和 Worker Secrets 只可查看名称。缺失 `NITRO_CRON_SECRET` 或 `NITRO_KNOWLEDGE_SYNC_TOKEN` 时，获授权后重新生成并同步 GitHub Secrets 与 Worker `small-alice-web-api`。禁止向模板写回旧 Vercel 集成键 `VERCEL_OIDC_TOKEN`、`VERCEL_DEEP_CLONE`、`DATABASE_URL` 或 `POSTGRES_HOST`。

## 生产发布

- [文档站 workflow](../../.github/workflows/docs-cloudflare-worker.yaml) 与 [API workflow](../../.github/workflows/api-cloudflare-worker.yaml) 均可手动触发，也监听 `dev` / `main` 的各自路径过滤器。审批生产交付前以当前 YAML 为准。文档生产验收走远端 `main` 的有效提交及 CI wrangler 部署；本地构建、Preview 或 CLI 上传不能替代。
- 需要生产时，在 `dev` 用 `git-commit` 分组提交，核对暂存区、[`.gitattributes`](../../.gitattributes) 的二进制规则和 [`.gitignore`](../../.gitignore)，推送 `dev` 后确认工作区干净。执行 `git fetch origin main dev`，切到 `main`、`git rebase dev`、普通 `git push origin main`，最后切回 `dev`。这些操作需要发布授权，禁止 force push。
- 本地先完成独立 `drill-docx` 转换及 Google Chrome 验收。远端确认 Actions checkout SHA、EMF/WMF 转换量与部署结果，再在 `https://drill.ruan-cat.com` 用同一浏览器和指定 URL 复验。目标图的视口截图及人工判读才证明布局通过。
- Nitro API 路由前缀为 `/v1/chat`、`/v1/search`、`/v1/knowledge/sync`、`/v1/knowledge/sync-runs`。已删除的 Vercel 项目与 `*.vercel.app` 地址不可作为回退目标。即使根 `.vercel/project.json` 仍有本地历史绑定，也禁止部署。迁移记录见 [Cloudflare 交接](../../reports/2026-11-10-vercel-to-cloudflare/2026-11-10-handoff.md)。

## 配置与钩子

- pnpm 隔离结构下，根 `node_modules/typescript` 不存在，不设 VSCode `typescript.tsdk`。无 locale 目录时保留 i18n-ally 移除状态。TODO Tree 仅推荐 `FanaticPythoner.better-todo-tree` 并保留旧 ID 的 unwanted 推荐。
- 根开发依赖精确锁定 `oxfmt@0.82.0` 与 `rumdl@0.4.1`，Markdown 中英数字间距只启用 rumdl `MD089`。批量入口 `pnpm format` 为 `rumdl fmt --no-cache . && oxfmt --write .`。pnpm 12 须在 [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml) 的 `publicHoistPattern` 提升 `"@rumdl/cli-*"`。保留 [`lint-staged.config.js`](../../lint-staged.config.js) 与 [云端格式化 workflow](../../.github/workflows/cloud-pr-prettier.yaml) 的文件名和唯一配置来源。LF 基线同时核对 `.gitattributes`、`.editorconfig`、[`.oxfmtrc.json`](../../.oxfmtrc.json)、`.vscode/settings.json`，全仓格式化和 renormalize 需授权。文档生成管线 [`scripts/build-doc-in-vercel/cleaners.ts`](../../scripts/build-doc-in-vercel/cleaners.ts) 仍调用 Prettier API，因此继续保留 `prettier`、`prettier-plugin-lint-md@1.0.1` 与 [`prettier.config.mjs`](../../prettier.config.mjs) 供该生成器使用。
- Memorix 在 `.claude.json`、`.codex/config.toml`、`.workbuddy/mcp.json`、`.qoder/mcp.json` 统一 `--mode micro`，全局 hooks 保持 `SessionStart`、`UserPromptSubmit`、`PreCompact`、`Stop`。同样输入重新跑 `use-memorix` 应为零差异。
- [simple-git-hooks.mjs](../../simple-git-hooks.mjs) 的 post-commit 只在 `git diff --ignore-cr-at-eol --quiet` 返回 0 且确有行尾差异时用 index blob 写回。真实改动保留并输出 `[post-commit] skip(含未提交改动)`，禁止用无条件 restore 或借 LF 对齐覆盖文件。先诊断钩子，再判断并行会话。修改钩子后只在主工作区使用全局 `init-prettier-git-hooks` 的 `scripts/install-simple-git-hooks.mjs` 重生成，禁止复制脚本进仓或在 linked worktree 安装。

## 项目技能

- [ask-matt](../skills/ask-matt/SKILL.md) 在描述模糊或询问技能时路由。[domain-modeling](../skills/domain-modeling/SKILL.md) 处理术语与架构决策，变更同步已有词汇表。[setup-matt-pocock-skills](../skills/setup-matt-pocock-skills/SKILL.md) 只用于首次配置 issue tracker、triage 标签和领域文档布局。
- [to-spec](../skills/to-spec/SKILL.md) 只在明确要求时固化已确认规格，未确认假设需标注，发布需授权。[wayfinder](../skills/wayfinder/SKILL.md) 用于跨会话的决策票，每张票需可验证完成判据，也遵守 `do-long-task` 的推进约定。
