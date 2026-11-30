# AI RAG Phase4 持久发现

> 条目格式：`- **<状态>｜<标题>**` + 结论 / 证据 / 后续 / 影响阶段。状态仅 `active` / `superseded` / `resolved`；只记录会改变后续决策的根因、风险、失败索引与禁止重复路径，去重维护，禁止流水账（≤80 行 / 20 条）。

## 1. 当前有效发现

- **active｜阈值拒答防线完全缺失**
  - 结论：原链路无 score threshold、负样本无法拒答；U1 已实现过滤与拒答分支，但默认 off，生产仍无阈值防线，待 U4 F1 标定启用。
  - 证据：`chat.ts:144-162`；`evidence/2026-11-28-u4-convergence.json`（threshold=off）。
  - 后续：U4（5.6）以黄金集 F1 拐点标定后才正式启用。影响阶段：U1 / U4。

- **active｜reranker 默认 noop 是显式决策，Phase4 已实现可插拔 LLM reranker**
  - 结论：当时判断为「noop 半成品」——原 `noop-reranker.ts` 原样返回 RRF 排名；后续 Phase4 已实现可插拔 LLM reranker：`rag-assembly.ts` 两阶段链路（检索 → rerank → 阈值过滤）配合 `llm-reranker.ts`（受候选数、token、超时、成本、缓存门禁约束），24 tests 全绿。默认 noop、生产零额度是显式决策而非没做，保留为回归防线。
  - 证据：`server/reranker/noop-reranker.ts`、`server/reranker/llm-reranker.ts`、`server/runtime/rag-assembly.ts`；`evidence/2026-11-29-u2-benefit-judgment.json`。
  - 后续：opt-in 开启需调高 `NITRO_RERANKER_TIMEOUT_MS`。影响阶段：U2。

- **active｜模型看不到 sourcePath，来源标注幻觉不可检测**
  - 结论：原 prompt 只传 content 数组；2.5 已改为 `[N] (sourcePath) content`，2.6 前端锚点已落地，保留为回归防线。
  - 证据：`chat.ts:153`、`packages/ai-vue/src/components/ai-chat/utils/source-anchor.ts:42-53`；`evidence/2026-11-28-u1-citation-anchor.log`。
  - 后续：markstream-vue 真实渲染下的点击可达性待生产/浏览器验收。影响阶段：U1。

- **active｜黄金集仅 1 条、负样本 0%，须增量补足后才可标定阈值**
  - 结论：原仅 `title-alice-001` 1 条；已增量至 25 条（20 answerable + 5 unanswerable，正好 20% 负样本），首条保留；`datasetVersion=f38a6d057dfe`。
  - 证据：`data/rag-gold-set.jsonl`；`evidence/2026-11-28-u0-baseline-snapshot.json`。
  - 影响阶段：U0 / U1 / U4。

- **active｜1.7/1.8 的 CLI 入口缺 provider 接线，local 模式当前不可执行**
  - 结论：原 `main()` 不构造 providers；已由任务 1.6b 补 `buildLocalProvidersFromEnv(env)`，仅 `--local` 构造，缺凭证报错、绝不静默回退 dry。
  - 证据：`scripts/run-rag-evaluation.ts:124-150`、`tests/run-rag-evaluation.test.ts`；`evidence/2026-11-28-u0-local-run1.json`。
  - 影响阶段：U0。

- **active｜3.1 Reranker 选型：Cloudflare 是否有可用 reranker 模型未证实**
  - 结论：当时判断为「账号上无可用 reranker 模型」，依据是 canary 中 `/ai/v1/rerank` 与 `@cf/baai/bge-reranker-base|large` 返回 400「No route for that URI」。用户 2026-11-29 已驳回该结论写入记忆——400 可能由模型未开通、凭据 scope 不足或路径错误导致，不能据此定论；须查 Cloudflare 官方模型目录后才能下结论。用户已选 LLM-as-judge 路径（现有 chat 额度），Cohere 需新 key 未采用。
  - 证据：canary `native-run-bge-m3 status=200`、`v1-rerank status=400`；`evidence/2026-11-29-u2-benefit-judgment.json`。
  - 影响阶段：U2。

- **active｜生产上线边界与检查单**
  - 结论：Production 唯一由用户合并 remote `main` 后由 GitHub Actions 构建并部署 Cloudflare Workers；agent 不执行本地 `wrangler deploy` / `vercel deploy`、不重建 `vercel.json`；本期无任何 workflow / vercel.json 改动（git status 已核实）。
  - 上线检查单：①U0~U4 证据齐备 ②`openspec validate --strict` 通过 ③生产 smoke 已留档（`evidence/2026-11-28-u4-production-verification.json` 4 题全过）。
  - 影响阶段：全期（§6.4）。

- **active｜生成侧 LLM-as-Judge 已落地并重开 4.1：判据仍不成立（有理据）**
  - 结论：4.0 前置任务组完成（工件链修订推翻决策 5.3/§7「本期不做 judge」，用户 2026-11-29 授权真实额度）。20 道可答题现生成答案并评分：**Faithfulness 均值 1.0、Answer Relevancy 均值 0.95**（17 题 3/3、3 题 2/3），judge 20 次 / 54356 tokens / 0 失败。3 题 2/3 全是「遗漏参考答案具体要点」而非答非所问。按 4.1 判据（0.7 线）不构成「检索正常但答案相关性差」的系统性失效 → 4.2~4.6 **保持 BLOCKED，但升级为「有生成侧证据的 BLOCKED」**，不再是「无证据可判」。
  - 证据：`evidence/2026-11-29-u3-generation-judge.json`（逐题 question/answer/contexts/评分/模型版本/token/延迟）、`evidence/2026-11-29-u3-go-no-go-verdict.json`、`tests/generation-metrics.test.ts` 6 用例。
  - 边界：答案级分数不覆盖检索指标；judge 失败不伪造分数；文本入库前 redact。如要解锁需产品决策修改判据口径（单题 <0.7 即触发）或另立 change 做答案完整性优化——本 change 不自行改判据。
  - 影响阶段：U3（4.1~4.6）、归档。

## 2. 已消解发现（结论与证据索引）

- **resolved｜U0 评估链路复用核实通过（非 stub）**：五文件 + CLI 真实实现，只复用不重建；dry 为接线冒烟（输出 skipped envelope、无指标骨架），local 才产指标；`configVersion` 仍历史遗留 `"ai-rag-phase3"`，沿用不改。证据：`evaluator.ts:98-199`、`run-rag-evaluation.ts:56-108`、`evidence/2026-11-28-u0-local-run1.json`。
- **resolved｜U0 查询向量缓存已接线（runner-side）**：`sha256(model\0query)` 为键持久化，local 包装 `createEmbedding`、dry 不创建；9 tests 全绿；缓存文件已 gitignore；typecheck 2 个既有错误（`rag-runtime.ts:176/:186`）未处理。证据：`server/evaluation/query-vector-cache.ts`、`evidence/2026-11-28-u0-cache-reproducibility.log`。
- **resolved｜CLI local provider 接线已补（1.6b，用户 2026-11-28 拍板）**：缺凭证抛可识别错误并编码 failed；11 tests 全绿；dry smoke `questionCount:25` / exit 0。证据：`tests/run-rag-evaluation.test.ts`、`evidence/2026-11-28-u0-local-run1.json`。
- **resolved｜U0 基线固化 + 缓存可复现**：25 题 local 评估，git `8d4b870`、datasetVersion `f38a6d057dfe`、topK=5 / noop / off；二次运行 diff 为空、embedding 调用 0。lexical 20 题 Recall 全 0；vector/hybrid R@5=0.85 / MRR=0.85 / NDCG=0.8213 / P@5=0.22（术语红线：PostgreSQL FTS 非 BM25）；15 负样本 goldMetrics=null。`main()` 用完 postgres 连接未关闭需 timeout 终止（exit 124），证据文件本身完整。证据：`evidence/2026-11-28-u0-baseline-snapshot.json`、`evidence/2026-11-28-u0-cache-reproducibility.log`。
- **resolved｜1.9 不接入 CI 评估门禁**：本期不加 CI workflow / 门禁代码；`rag-sync-schedule.yaml` 是空转留档且 AGENTS.md 禁改；方案 C 唯一同步事实源 = 本地 CLI `rag:sync`。
- **resolved｜2.1 U1 落地核实**：top5 硬编码实为 `chat.ts:146`；仓库只用 `NITRO_*`，设计稿 `RAG_*` 已回写纠偏；真正渲染 sources 的是 `AiChat.vue` 两处重复块（`sourceHref` 已含 headingAnchor，`snippet` 后端未发）。证据：`design.md:54/69`、`proposal.md:16/39`、`tasks.md` 对应行。
- **resolved｜2.6 正文 `[来源N]` 可点击锚点落地**：`renderSourceAnchors()` 挂 AiChat.vue 两个 `MarkdownRender` 分支；30 tests 全绿、`pnpm typecheck` clean；markstream-vue 真实渲染未做浏览器验证。证据：`source-anchor.ts:42-53`、`evidence/2026-11-28-u1-citation-anchor.log`。
- **resolved｜U1 server 参数化 + 阈值拒答 + sourcePath 上下文落地**：`NITRO_CHAT_TOP_K` / `NITRO_SCORE_THRESHOLD` 经 envFieldMap 抬升；请求级 clamp（[1,20]/[0,1]）；拒答走 `chat.ts:196-200` data-stream `0:"根据现有资料无法回答"`，覆盖流式/非流式；30 tests 全绿。HEAD 既有 2 失败（`neon-query-driver` / `package-boundary`）未处理。证据：`tests/runtime-config.test.ts` 等、`evidence/2026-11-28-u1-default-regression.log`。
- **resolved｜2.9 topK 对照：5→8→10 无实质收益**：三档 R@5/MRR@5/NDCG@5/P@5 不变，仅 R@10 0.85→0.95；lexical 全 0；保持 top_k=5。过程纠偏：candidateLimit=20 污染与池化求均口径已修正。证据：`evidence/2026-11-28-u1-topk-comparison.json`。
- **resolved｜U2 provider-agnostic 底座落地（3.2/3.4/3.5）**：`NITRO_RERANKER`（noop|llm|disabled）+ 7 参数接入 envFieldMap；`nitro.config.ts` 默认 noop；扩召回仅 `mode==="llm"` 生效；生产未注入 factory 时永远 noop、零额度；24 tests 全绿。证据：`tests/runtime-config.test.ts` 等、`evidence/2026-11-28-u2-noop-regression.json`。
- **resolved｜5.1/5.2 chunk 适性只读核实，不触发全量重同步**：全语料 290 md / 6213 chunks；中文句读边界与表格原子性抽样通过；判据不成立 → 5.3/5.4 skipped。证据：`evidence/2026-11-28-u4-chunk-aptitude-report.json`。
- **resolved｜U3 go/no-go 判据不成立：不引入查询改写**：无「基线召回不足 / 检索正常但答非所问」证据；4.2~4.6 BLOCKED、4.7（HyDE/MMR）豁免。证据：`evidence/2026-11-28-u0-baseline-snapshot.json`、`evidence/2026-11-28-u1-topk-comparison.json`。
- **resolved｜U2 LLM reranker 落地 + 小样本对照：保留但默认 noop**：3.3 用 AI SDK `generateText`+`createOpenAI` 实现 `LlmRerankerClient` 并注入 factory；3.6 noop 全量回归与 U0 基线逐字节一致；3.7 六题 noop R@5=0.8333/MRR=0.7222/NDCG=0.75 → LLM 0.9444/0.8056/0.8607；3.8 判据：~23s/题（noop ~1.5s）+ chat 额度不满足生产默认门槛，灰度开关就绪按需开启；首次未做 ID 映射的 8 题结果废弃。证据：`evidence/2026-11-28-u2-noop-regression-compare.json`、`evidence/2026-11-29-u2-reranker-comparison.json`、`evidence/2026-11-29-u2-benefit-judgment.json`。

## 3. 固定约束

- `tasks.md` 是唯一任务源；没有命令与输出证据不得勾选（§0.4）。
- 术语红线：PostgreSQL FTS 不得表述为 BM25（design §3.6 边界 6）。
- 方案 C：本地 CLI rag:sync 直连 Neon 是唯一同步事实源，禁 CI/GA 侧同步；禁 neonctl；Neon 固定资源 org-super-fog-48541962 / patient-cloud-43432277 / neon-smallalice-ai-rag，禁新建同用途资源。
- `NITRO_SYNC_DATABASE_URL` 必须 non-pooled；重同步串行且执行前确认无并发（5.4 四条件缺一不可）。
- 多模态属第三期；AI SDK v4→v5 归 ai-sdk-phase4 独立 change，与本 change 完全解耦。
