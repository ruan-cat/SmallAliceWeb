# 2026-11-27 文档助手面板进度

## 1. 当前快照

- 当前 checkpoint：聊天上游已换成喜鹊公网，模型菜单来自 `/v1/models`
- 当前 task：推送后验收生产对话
- 状态：34/34 已勾选；dev 与本地 preview 已通过
- 最近验证：`http://localhost:4174/` 用 `group/chat` 完成对话
- 阻塞：生产 Worker 还没有这次提交
- 下一步：推送 `dev`，等两个 Cloudflare workflow 成功后再测生产
- 证据索引：`evidence/2026-11-27-preview-browser.md`

## 2. 最近验证

1. 停止按钮左缘与通知、输入卡片对齐，高 28px。
2. 打开菜单后焦点进入菜单，Esc 关闭并把焦点还给可编辑节点。
3. phase4 目录未纳入本轮改动。
