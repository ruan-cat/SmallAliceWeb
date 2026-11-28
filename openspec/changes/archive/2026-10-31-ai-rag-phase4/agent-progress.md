# AI RAG Phase4 执行进度

## 1. 当前快照

- Change：`2026-10-31-ai-rag-phase4`；Schema：`spec-driven`。
- 当前 checkpoint：§6 验收通过 + 4.0 judge 前置组完成并真实评测（45/50 已勾选，5 项 BLOCKED）。
- 当前 task：无可执行任务——剩余 4.2~4.6 经 4.0 生成侧证据重开 4.1 后判据仍不成立（Answer Relevancy 均值 0.95>0.7、Faithfulness 1.0、3 题 2/3 为要点遗漏非答非所问），保持 BLOCKED（现在是有生成侧证据的 BLOCKED），非遗漏。
- 状态：执行中——U2 reranker 已由用户拍板 LLM-as-judge 路径并完成小样本对照，结论「保留但默认 noop」（~23s/题 + chat 额度不满足生产默认门槛）；生产默认 topK=5 / threshold=off / reranker=noop / 查询改写 off / chunk 不变。
- 本文件为覆盖式快照：每完成一个 checkpoint 覆盖更新，只保留当前状态，不逐条追加流水（≤40 行）。

## 2. 最近验证

- ai-rag-api 全量：210/212 tests 通过；2 失败为 HEAD 既有债务（neon-query-driver / package-boundary），本 change 未引入。
- ai-vue：source-anchor 6 + ai-chat 24 = 30 tests 全绿；SMA U1 合同/配置/prompt/路由 30 tests；U2 config/assembly/reranker 24 tests；vitepress plugin 9 tests。
- 生产验证 4 题全过（2 正样本目标来源命中 + 2 负样本无高置信召回）；`openspec validate --strict` exit 0。

## 3. 阻塞点与边界

- U3 4.2~4.6 标 BLOCKED（判据不成立），4.1/4.7 完成并留判据；LLM-as-Judge 生成侧相关性属 §7 独立输入。
- 5.3/5.4 SKIPPED：chunk 适性核实未发现中文段落切碎或表格拦腰切断，无全量重同步。
- 未经授权不执行 `git commit` / 本地 `wrangler deploy` / `vercel deploy`；Production 只由用户合并 remote main 后 GitHub Actions 部署；本期无 workflow / vercel.json 改动（git status 已核实）。
- 用户自有脏改动 `prompts/01.prompts.md` 不纳入本 change。

## 4. 下一步

1. 完成 §6 验收（6.1~6.4）：证据审计、勾选审计、validate --strict、上线检查单（已写入 agent-findings.md）。
2. 本 change 不提交；由用户决定 commit/push 时机。

## 5. 证据索引

1. `evidence/2026-11-29-u2-reranker-comparison.json` — U2 reranker on/off 6 题对照（含 bad case / 延迟 / 额度说明）。
2. `evidence/2026-11-29-u2-benefit-judgment.json` — U2 收益判据：保留但默认 noop。
3. `evidence/2026-11-28-u4-convergence.json` — 最终参数固化（topK=5 / threshold=off / reranker=noop / 查询改写 off / chunk 不变）。
