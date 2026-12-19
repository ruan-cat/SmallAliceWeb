# SmallAliceWeb

VitePress 文档站与 Nitro RAG API monorepo。根 `CLAUDE.md`、`GEMINI.md` 只指向本文件。`drill-docx/` 是独立仓库，跨仓操作先核对根目录和授权。

## 设计与开发

- 聊天面板、模型选择与主题先读 [DESIGN.md](DESIGN.md) 和 [HTML 原型](designs)。生产组件在 [ai-vue](packages/ai-vue)，展示面在 [ai-vue-doc](packages/ai-vue-doc)。`elx-*` 属于第三方，只用样式覆盖或包装层。使用 [superdesign](.agents/skills/superdesign/SKILL.md) 或 [21st-ui](.agents/skills/21st-ui/SKILL.md) 设计时，禁止直接把 React + Tailwind 产物放进 Vue 包。
- 用户粘贴含 `schemaVersion: "1.0"`、`selector`、`fallbackPath`、`styles`、`box`、`sourceHint` 的 JSON 时，走 [元素指认与取证](.agents/references/project-operations.md#元素指认与浏览器)。验收走 `agent-browser`，禁止安装 Playwright、下载 Chromium 或新增根 `.mcp.json`。
- 用 `pnpm docs:dev`、`pnpm docs:build`、`pnpm docs:preview`、`pnpm typecheck` 和 `pnpm format`。测试用 Vitest，`describe` 包 `test`，按包放 `tests/` 或 `src/tests/`。Markdown 表格居中、三级标题编号，Vue 片段用 `vue` 围栏及 `<template>`，JS/TS 注释用 JSDoc。
- OpenSpec 使用全局 `openspec`，不复制 `openspec-*` 到仓内。技能路由、本地领域建模和任务拆分约束见 [项目操作细则](.agents/references/project-operations.md#项目技能)。

## 云端与发布

- Windows 禁止运行、安装后调用或在脚本中引入 `neonctl`，用官方 `neon`。固定 Neon org `org-super-fog-48541962`、project `patient-cloud-43432277`、关联数据库 `neon-smallalice-ai-rag`，禁止创建同用途资源。查询、迁移和云端变更需用户授权，凭据禁止进入仓库、终端日志或对话。[本地环境重建](.agents/references/project-operations.md#本地环境重建) 只向忽略的 `.env.local` 写真实值。
- 生产在 Cloudflare，`small-alice-web-docs` 服务 `drill.ruan-cat.com` 与 `small-alice-web.ruan-cat.com`，`small-alice-web-api` 服务 `smallalice-docs-ai-nitro-api.ruan-cat.com`。GitHub Actions 使用 wrangler。两个 Vercel 项目 `small-alice-web-odse`、`smallalice-docs-ai-nitro-api` 已删除，禁止 `vercel env pull`、`vercel link`、`vercel deploy`、Git Integration 或恢复根 `vercel.json`。保护 [RAG 同步定时 workflow](.github/workflows/rag-sync-schedule.yaml)。
- 在 `dev` 开发，生产用经授权的 `dev → main` 常规推送链，禁止强推或本地产物替代 CI。触发条件、EMF/WMF 证据和验收顺序见 [生产发布](.agents/references/project-operations.md#生产发布)。
- 生成发版或更新日志时先确认 major/minor/patch，Conventional Commits 由 `relizy-runner` 汇总到 [CHANGELOG.md](CHANGELOG.md)，预览用 `pnpm run changelog:dry`，禁止新增 changeset。

## 配置、钩子与复盘

- [钩子保护](.agents/references/project-operations.md#配置与钩子) 不可放宽。禁止在 post-commit 无条件 `git restore --worktree`；真实未提交改动必须跳过，仅可修复已提交文件的 CRLF/LF 幽灵差异。
- 已解决问题见 [事故索引](docs/incidents/README.md)。新增复盘用全局 `record-bug-fix-memory` 技能记录。按要求写报告到 `docs/reports/YYYY-MM-DD-英文短横线名.md`，中文一级标题带日期，开头注明 Agent 和模型、日志块标 `log`。
