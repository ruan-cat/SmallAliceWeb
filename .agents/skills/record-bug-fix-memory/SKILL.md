---
name: record-bug-fix-memory
description: >-
  当用户要求在 bug 已经定位并修复后，记录排错经验、事故结论、AI 记忆更新、
  复盘摘要或本地 MCP 记忆时使用。这个技能只负责沉淀
  "发生了什么、为什么会发生、如何修好、以后要记住什么"，
  不要把它用于实际修复 bug。
template-version: "2.0.0"
metadata:
  author: openspec
  version: "1.0"
  generatedBy: "1.1.1"
---

# 记录 Bug 修复记忆

## 1. 概述

使用这个技能，把已经完成的排错结果沉淀成可复用的长期记忆。

目标是保存根因、有效修复路径、错误假设和验证证据，让后续 agent 不再重复同样的弯路。

核心原则：记录决策链，不记录流水账。

## 2. 存储架构

本技能采用**双层存储架构**：

- **SKILL.md**：只放流程指导 + 案例摘要索引（保持精简，不超过 150 行流程指导）
- **独立案例文件**：每条详细事故记录写成独立的 `YYYY-MM-DD-{slug}.md` 文件，与 SKILL.md 同目录

**禁止**将完整事故记录正文内嵌到 SKILL.md 中。SKILL.md 中只保留摘要索引。

### 2.1. 目录结构

```plain
.agents/skills/record-bug-fix-memory/
├── SKILL.md                              # 流程指导 + 摘要索引
├── 2026-03-28-unocss-color-safelist.md   # 详细案例
├── 2026-03-29-nitro-dual-runtime.md      # 详细案例
└── ...                                   # 更多案例文件
```

### 2.2. 案例文件命名规范

- 格式：`YYYY-MM-DD-{slug}.md`
- slug 使用小写英文 + 短横杠，简明描述事故主题
- 示例：`2026-03-28-unocss-config-driven-color-safelist.md`

### 2.3. 案例文件必填结构

```markdown
# YYYY-MM-DD {事故简述}

## 1. 问题现象

{从用户视角看，哪里坏了}

## 2. 实际根因

{真正出错的地方}

## 3. 关键误导点

{哪个错误假设或误导信号浪费了时间}

## 4. 有效修复

{真正解决问题的改动}

## 5. 验证方式

{证明修复成功的证据}

## 6. 后续约束

{未来 agent 必须先检查什么、避免什么}
```

### 2.4. 摘要索引格式（写在 SKILL.md 的"案例索引"章节中）

```markdown
### {事故简述}（YYYY-MM-DD）

- 详细案例：`YYYY-MM-DD-{slug}.md`
- 适用场景：{一句话描述触发条件}
- 关键约束：{一句话核心教训}
```

## 3. 何时使用

在以下场景使用这个技能：

- 用户要求更新 AI 记忆文档、记录经验教训、补充事故记录、编写复盘摘要。
- bug 已经完成复现，且有效修复路径已经明确。
- 这条经验是仓库特有知识，应该对未来 agent 可见。
- 需要把结论同步到本地 MCP 记忆，例如 Memorix。

以下情况不要使用这个技能：

- bug 还在调查中，根因没有确认。
- 用户要求的是修复实现，而不是经验沉淀。
- 你手里只有猜测、片段证据或临时绕过方案。

## 4. 前置输入

开始写记忆前，必须能回答下面六个问题：

1. 对用户来说，表面现象是什么？
2. 实际根因是什么？
3. 哪个错误假设或误导信号浪费了时间？
4. 最终是哪一个具体改动修好了问题？
5. 用什么验证证明修复成立？
6. 这条记忆应该写到哪里？

如果有任何一个问题答不上来，先完成排错，不要提前写记忆。

## 5. 写到哪里

- **详细案例**：写到本技能目录下的独立 md 文件（默认落点）
- **摘要索引**：同步更新 SKILL.md 的"案例索引"章节
- **跨会话的本地记忆**：写到 Memorix，类型用 `gotcha`、`decision` 或 `problem-solution`
- **仓库级规则**：只有当经验会影响整个仓库的未来 agent 时，才同步写入根级 `CLAUDE.md`、`AGENTS.md`、`GEMINI.md`

## 6. 记录流程

1. 先确认 bug 已经理解清楚并且修复完成。
2. 把结果压缩成 4 到 6 条高信号事实。
3. 创建独立案例文件 `YYYY-MM-DD-{slug}.md`，按必填结构写入详细内容。
4. 在 SKILL.md 的"案例索引"章节追加一条摘要索引。
5. 如果经验影响整个仓库，同步更新根级 AI 记忆文档。
6. 用同样的结论更新 Memorix，并选对记忆类型。
   - 如果当前会话没有实际暴露 Memorix MCP 工具，就必须明确告诉用户"本会话无法写入 Memorix"，不能因为仓库文档声明"可用"就假定真的已经拿到工具。
7. 回读一遍文本，删掉瞬时噪音、猜测和低价值命令历史。
8. 如果用户还要求提交 commit，把提交动作交给单独的 git 工作流处理。

## 7. 写入经验时必须保留的额外信息

如果这次 bug 与仓库已有事故模式相似，写记忆时不要遗漏下面这些额外信息：

- 这次问题是否打破了某个"用户已确认稳定"的基线
- 是否存在"不要乱改"的配置
- 首个可信信号来自哪里，是终端日志、浏览器 console、网络请求，还是构建输出
- 这次修复属于哪一类：依赖实例统一、废弃 API 清理、导入路径修正、类型断言补齐、构建配置兜底、依赖入口兼容、模板层覆盖、样式层补齐、还是启动前置准备
- 这次是否存在误导性很强的假象
- 最终验证是否基于 fresh 进程、fresh 日志和 fresh 页面，而不是历史缓存

## 8. 验证证据写法

未来写事故记录时，优先记录可重复验证的证据，而不是模糊措辞。

- 好的写法：`pnpm exec tsc --noEmit 输出中相关错误为 0`
- 好的写法：`fresh dev.stderr 为空`
- 好的写法：`修复文件均无类型错误输出`
- 好的写法：`pnpm install 后依赖版本一致，peer dependency 无冲突`
- 不好的写法：`应该没问题了`
- 不好的写法：`看起来像是好了`

## 9. 不要写成什么

把根级 AI 记忆经验吸收到技能里，不等于把技能写成修复手册。下面这些内容不应该成为这个技能的主体：

- 大段命令执行流水
- 与当前仓库无关的泛化 debug 理论
- 逐条罗列所有试错过程
- 把某一次临时绕过方案包装成永久规则
- 用"必须执行这些命令"代替"应该记录哪些结论"

## 10. 好记忆的特征

- 解释清楚"为什么会坏"，而不是只写跑了什么命令
- 明确指出第一条可信线索，说明它如何打破错误假设
- 用可复用的方式描述最终修复
- 写出未来 agent 可以重复执行的验证动作
- 让下一次排错明显更短

## 11. 常见错误

- 根因还没确认，就开始写猜测性结论
- 写成很长的 debug 日记，而不是可复用结论
- 仓库级经验写到了错误的位置
- 没把导致绕路的错误假设写出来
- 把修复说明和记忆沉淀混在一起
- 忘了同步本地 MCP 记忆
- 只因为仓库记忆文件声明"有 Memorix"，就跳过当前会话工具可用性核对
- **把完整事故记录正文写进 SKILL.md 而不是独立案例文件**

## 12. 边界

这个技能只负责记忆沉淀和总结。

它不能替代调试、实现、测试和修复工作流。如果 bug 还没修好，先使用合适的调试或实现技能，等结果稳定后再回到这个技能做经验沉淀。

## 13. 案例索引

> 此章节在初始化时为空。随着项目中实际的 bug 修复经验积累，按照第 2.4 节的格式逐步补充摘要索引。
> 详细案例内容写入同目录下的独立 md 文件，不要写在这里。

### 13.1 Windows neonctl CPU 自旋事故（2026-07-31）

- 详细案例：`2026-07-31-windows-neonctl-cpu-spin.md`
- 适用场景：Windows 上运行 Neon CLI 后，`cmd.exe -> node.exe` 一次性命令链无输出且长期占用 CPU。
- 关键约束：禁止直接使用 `neonctl`；云端资源操作统一使用官方 `neon`，并以进程 CPU 采样和 `pnpm run neon:guard` 作为防回归证据。

### 13.2 Nuxt Content 跨运行时世代解析事故（2026-08-01）

- 详细案例：`2026-08-01-nuxt-content-monorepo-compatibility.md`
- 适用场景：pnpm monorepo 中 `shadcn-docs-nuxt`、Nuxt、Content 与 H3 的实际解析跨越 Nuxt 3/H3 v1 和 Nuxt 4/H3 v2 边界。
- 关键约束：把主题、Content、Nuxt/Nitro 与 H3 作为整体兼容矩阵验证；禁止用跳过 Content prerender 或关闭搜索掩盖依赖失配。

### 13.3 Vercel 上传部署触发 git-changelog git config --local 失败（2026-08-09）

- 详细案例：`2026-08-09-vercel-git-changelog-config-failed.md`
- 适用场景：Vercel CLI 上传部署（非 Git 集成克隆）时，构建目录无 `.git`，`@nolebase/vitepress-plugin-git-changelog` 在 `buildStart` 无条件执行 `git config --local core.quotepath false` 失败（exit 128）。
- 关键约束：`setUserConfig` 的 `gitChangelog` 配置必须保留 `shouldDisableGitChangelog()` 检测逻辑；Vercel production 部署优先使用 Git 集成方式避免丢失 `.git` 目录。**2026-11-11 起文档站现行生产为 Worker `small-alice-web-docs`（GitHub Actions + wrangler），本条 Git 集成约束仅适用于 Vercel 回滚场景。**

### 13.4 Vercel 自定义 pnpm 安装未启用 Corepack（2026-08-10）

- 详细案例：`2026-08-10-vercel-pnpm-corepack-meta-fetch-fail.md`
- 适用场景：Vercel 自定义 Install Command 为 `pnpm install`，`packageManager` 声明未生效，安装阶段出现 `ERR_INVALID_THIS` / `ERR_PNPM_META_FETCH_FAIL`。
- 关键约束：目标 Project 的 Production、Preview、Development 必须维护 `ENABLE_EXPERIMENTAL_COREPACK=1`，并用真实 Git 构建日志确认最终 pnpm 版本；prebuilt 部署不能替代安装链验收。

### 13.5 Nitro standalone output 丢失 pnpm npm alias 依赖（2026-08-18）

- 详细案例：`2026-08-18-nitro-pnpm-alias-tracing.md`
- 适用场景：pnpm monorepo 中 Nuxt/Nitro 构建成功，但 `.output` 运行时因 npm alias 的逻辑包名未进入 standalone output 而 `MODULE_NOT_FOUND`。
- 关键约束：把 build、standalone runtime、真实部署视为独立验收门；优先显式部署包 runtime dependency，禁止因单个 alias tracing 缺口全局启用 `nodeLinker: hoisted` 或 `shamefullyHoist`。

### 13.6 napi Canvas 原型不可变与 drawImage 原生类型检查（2026-08-23）

- 详细案例：`2026-08-23-napi-canvas-prototype-and-typecheck.md`
- 适用场景：对 @napi-rs/canvas 等 napi 类做 instance hack 或包装（EMF 转换 shim、canvas 类 polyfill）。
- 关键约束：napi 类原型不可变，instanceof 适配用 `Symbol.hasInstance`、禁止 `setPrototypeOf`；drawImage 等 API 只接受原生实例，附加方法直接挂实例属性、禁止 Proxy；对方库 try/catch 宽容路径会静默吞掉绘制错误，验证必须检查输出内容质量而非只看"转换成功"。

### 13.7 EMF 字体覆盖与生产容器验收（2026-08-23）

- 详细案例：`2026-08-23-emf-font-coverage-production-validation.md`
- 适用场景：Vercel 容器将 EMF 转 PNG 后，图片内的中文空白、乱码或豆腐块。
- 关键约束：字符集必须从 `emf-converter → Canvas fillText` 的可读输出提取；以 TTF cmap 测试约束资产，并用 Git SHA、Vercel 容器日志和可见 Chrome 验收闭环；空临时文件不得机械提交。

### 13.8 EMF+ Dual 与 SVG 视觉门禁（2026-08-24）

- 详细案例：`2026-08-24-emf-dual-svg-visual-gates.md`
- 适用场景：EMF+ Dual、SVG 默认输出或 Agent Browser 验收中出现文字/图形错位、重复、裁剪或“资源正常但画面不对”。
- 关键约束：先以 GDI+ 和目标图截图判断相对几何；Dual 必须避免双层回放，SVG 的局部位图/裁剪仍需逐样本门禁，MIME 和加载数不能替代视觉验收。

### 13.9 AI RAG 生产流式协议误判与 goal 自动续跑事故（2026-08-25）

- 详细案例：`2026-08-25-ai-rag-responses-goal-loop.md`
- 适用场景：生产模型流式回归因错误使用 Chat Completions 路径而失败，且自动目标续跑反复执行同一阻塞探测。
- 关键约束：固定验证 Responses API SSE 合同；工具或权限缺失、或同一阻塞连续三次时必须暂停并记录阻塞指纹，不能以重试取代根因确认。

### 13.10 Vercel 项目绑定误判与生产浏览器验收缺口（2026-09-01）

- 详细案例：`2026-09-01-vercel-project-binding-production-browser-closure.md`
- 适用场景：多 Vercel 项目 monorepo 中，数据库环境变量被误判为缺失，或只完成本地/Preview/API 验证而未完成 Git-triggered Production 与真实浏览器验收。
- 关键约束：先核对 `.vercel/project.json` 和目标项目，再执行 `vercel env ls`；以同一 Git SHA 的 Production Ready 日志和有头 Agent Browser 的页面/API/来源/停止证据组成闭环，禁止把部分流式状态包装成完整回答成功。**2026-11-11 起文档站现行生产为 Worker `small-alice-web-docs`；Vercel Git-triggered Production 与 `vercel env` 核对仅适用于回滚，现行应以 GitHub Actions 日志与 `https://drill.ruan-cat.com` 验收闭环。**

### 13.11 冗余 main-sync worktree 遗留事故与纠偏（2026-09-02）

- 详细案例：`2026-09-02-redundant-main-sync-worktree.md`
- 适用场景：agent 创建「临时」git worktree/分支/目录等设施后未清理，或后续会话把一次性绕路 workaround 当作既定流程复用。
- 关键约束：agent 自建临时资源必须同会话清理；发布 main 一律 `git push origin dev:main`（先确认 fast-forward），禁止重建 main 同步 worktree；写入 memorix 时区分「最优解」与「历史遗留」。

### 13.12 ai-vue-doc 本地 dev 多层叠加故障修复（2026-09-05）

- 详细案例：`2026-09-05-ai-vue-doc-local-dev-fix.md`
- 适用场景：shadcn-docs-nuxt 站点 dev 启动即崩、SSR 全站 500/404-UI、客户端不水合且 console 无错；或 h3 v1/v2 混世、`.client` 插件依赖未被 optimizeDeps 预构建。
- 关键约束：catch-all 路由会把 404 渲染成 HTTP 200，验证必须断言内容；h3 裸导入未声明用 `packageExtensions` 注入而非全局 override；`.client` 插件的依赖树用 `optimizeDeps.include`（嵌套 `>` 语法）显式纳入；浏览器无错不水合时用 `#__nuxt.__vue_app__` + 动态 import entry 抓真实 SyntaxError。

### 13.13 ai-rag sync-runs 生产 500：reserved executor stub 与直连查询失配（2026-10-16）

- 详细案例：`2026-10-16-ai-rag-sync-runs-reserved-executor-500.md`
- 适用场景：给 `SyncSqlExecutor` 等带「显式抛错 stub」契约的执行器替换注入实现、或给同步服务新增查询方法时；也适用于「单测全绿但生产稳定 500」的排查分流。
- 关键约束：reserved executor 契约是一切 SQL 必须先 `reserve()`，新增方法默认直连 `execute()` 必炸；真实服务与真实 executor 的组合必须有拼装级测试；503（未装配）与 500（执行抛错）的分界是首个可信分流信号。

### 13.14 bumpp --dry-run 不存在导致误发版并推送远端（2026-11-02）

- 详细案例：`2026-11-02-bumpp-dry-run-not-a-dry-run.md`
- 适用场景：执行发版工具链的"只读校验/dry-run"命令，尤其是引用技能文档里的 `bumpp --dry-run`；或工作树中存在他人并发改动时运行会提交全部跟踪文件的命令。
- 关键约束：bumpp 没有 `--dry-run`/`--no-commit`/`--no-push`，未知 flag 被静默忽略且 `--commit`/`--push` 默认为 true，加 `--yes` 等于直接发布；发版命令前必须先 `--help` 核实 flag，只读校验统一用 `relizy-runner ... --dry-run`。

### 13.15 AI 聊天面板发送按钮 disabled：生产 Shadow DOM 真故障与本地合成输入假信号（2026-11-02）

- 详细案例：`2026-11-02-chat-sender-shadow-dom-disabled.md`
- 适用场景：`container-with-shadow` 变体下 XSender 输入失效/按钮恒 disabled；或只在本地已修复配置上验证就判定生产现象真假；或依赖合成输入判断输入类故障。
- 关键约束：本地验收必须对齐生产 variant 与构建产物；判定输入故障前先做真人物理键盘基线；探针用 `getSender().constructor.version` 与 `senderState.isEmpty`，`exposed.getPlugin()` 恒返回内联副本不能用来证伪；agent-browser 必须在单次 `batch` 内完成 open→交互→取证，跨命令标签页会漂移成 `about:blank`。

### 13.16 未读 Nitro 官方文档就手写环境变量加载（2026-11-29）

- 详细案例：`2026-11-29-nitro-env-skip-official-docs.md`
- 适用场景：框架本地环境变量、启动脚本或配置引导「看起来缺一个加载器」时，先写 `node --import`、`parseEnv` 或 `argv` 嗅探。
- 关键约束：先读该版本官方文档和同名示例；示例没有解析器就不要自造。Nitro 项目根是包目录，`.env` / `.env.local` 放在 `nitro.config.ts` 旁边，由 `nitro dev` 自己加载。

## 14. 本仓库落点覆盖

- 本仓库的 bug 经验优先记录在当前技能目录：`.agents/skills/record-bug-fix-memory/*.md`
- 根级 `CLAUDE.md`、`AGENTS.md`、`GEMINI.md` 只在用户明确要求同步 AI 记忆文档时才更新
