# 项目事故索引

按日期查找已验证的修复。点击标题查看原始证据。新增案例使用全局 `record-bug-fix-memory` 技能，在本目录独立存档并补充索引。

### [Windows neonctl CPU 自旋事故（2026-07-31）](./2026-07-31-windows-neonctl-cpu-spin.md)

- 适用场景：Windows 上运行 Neon CLI 后，`cmd.exe -> node.exe` 一次性命令链无输出且长期占用 CPU。
- 关键约束：禁止直接使用 `neonctl`；云端资源操作统一使用官方 `neon`，并以进程 CPU 采样和 `pnpm run neon:guard` 作为防回归证据。

### [Nuxt Content 跨运行时世代解析事故（2026-08-01）](./2026-08-01-nuxt-content-monorepo-compatibility.md)

- 适用场景：pnpm monorepo 中 `shadcn-docs-nuxt`、Nuxt、Content 与 H3 的实际解析跨越 Nuxt 3/H3 v1 和 Nuxt 4/H3 v2 边界。
- 关键约束：把主题、Content、Nuxt/Nitro 与 H3 作为整体兼容矩阵验证；禁止用跳过 Content prerender 或关闭搜索掩盖依赖失配。

### [Vercel 上传部署触发 git-changelog git config --local 失败（2026-08-09）](./2026-08-09-vercel-git-changelog-config-failed.md)

- 适用场景：Vercel CLI 上传部署（非 Git 集成克隆）时，构建目录无 `.git`，`@nolebase/vitepress-plugin-git-changelog` 在 `buildStart` 无条件执行 `git config --local core.quotepath false` 失败（exit 128）。
- 关键约束：`setUserConfig` 的 `gitChangelog` 配置必须保留 `shouldDisableGitChangelog()` 检测逻辑；Vercel production 部署优先使用 Git 集成方式避免丢失 `.git` 目录。**2026-11-11 起文档站现行生产为 Worker `small-alice-web-docs`（GitHub Actions + wrangler），本条 Git 集成约束仅适用于 Vercel 回滚场景。**

### [Vercel 自定义 pnpm 安装未启用 Corepack（2026-08-10）](./2026-08-10-vercel-pnpm-corepack-meta-fetch-fail.md)

- 适用场景：Vercel 自定义 Install Command 为 `pnpm install`，`packageManager` 声明未生效，安装阶段出现 `ERR_INVALID_THIS` / `ERR_PNPM_META_FETCH_FAIL`。
- 关键约束：目标 Project 的 Production、Preview、Development 必须维护 `ENABLE_EXPERIMENTAL_COREPACK=1`，并用真实 Git 构建日志确认最终 pnpm 版本；prebuilt 部署不能替代安装链验收。

### [Nitro standalone output 丢失 pnpm npm alias 依赖（2026-08-18）](./2026-08-18-nitro-pnpm-alias-tracing.md)

- 适用场景：pnpm monorepo 中 Nuxt/Nitro 构建成功，但 `.output` 运行时因 npm alias 的逻辑包名未进入 standalone output 而 `MODULE_NOT_FOUND`。
- 关键约束：把 build、standalone runtime、真实部署视为独立验收门；优先显式部署包 runtime dependency，禁止因单个 alias tracing 缺口全局启用 `nodeLinker: hoisted` 或 `shamefullyHoist`。

### [临时构建 wrapper、错误取证与安全退役（2026-08-20）](./2026-08-20-temporary-build-wrapper-diagnostics-retirement.md)

- 适用场景：构建排障时引入固定堆大小、工作目录或环境变量的临时脚本。
- 关键约束：保留原始错误证据，核对所有调用方和复验结果后再退役临时脚本。

### [EMF 字体覆盖与生产容器验收（2026-08-23）](./2026-08-23-emf-font-coverage-production-validation.md)

- 适用场景：Vercel 容器将 EMF 转 PNG 后，图片内的中文空白、乱码或豆腐块。
- 关键约束：字符集必须从 `emf-converter → Canvas fillText` 的可读输出提取；以 TTF cmap 测试约束资产，并用 Git SHA、Vercel 容器日志和可见 Chrome 验收闭环；空临时文件不得机械提交。

### [napi Canvas 原型不可变与 drawImage 原生类型检查（2026-08-23）](./2026-08-23-napi-canvas-prototype-and-typecheck.md)

- 适用场景：对 @napi-rs/canvas 等 napi 类做 instance hack 或包装（EMF 转换 shim、canvas 类 polyfill）。
- 关键约束：napi 类原型不可变，instanceof 适配用 `Symbol.hasInstance`、禁止 `setPrototypeOf`；drawImage 等 API 只接受原生实例，附加方法直接挂实例属性、禁止 Proxy；对方库 try/catch 宽容路径会静默吞掉绘制错误，验证必须检查输出内容质量而非只看"转换成功"。

### [EMF+ Dual 与 SVG 视觉门禁（2026-08-24）](./2026-08-24-emf-dual-svg-visual-gates.md)

- 适用场景：EMF+ Dual、SVG 默认输出或 Agent Browser 验收中出现文字/图形错位、重复、裁剪或“资源正常但画面不对”。
- 关键约束：先以 GDI+ 和目标图截图判断相对几何；Dual 必须避免双层回放，SVG 的局部位图/裁剪仍需逐样本门禁，MIME 和加载数不能替代视觉验收。

### [AI RAG 生产流式协议误判与 goal 自动续跑事故（2026-08-25）](./2026-08-25-ai-rag-responses-goal-loop.md)

- 适用场景：生产模型流式回归因错误使用 Chat Completions 路径而失败，且自动目标续跑反复执行同一阻塞探测。
- 关键约束：固定验证 Responses API SSE 合同；工具或权限缺失、或同一阻塞连续三次时必须暂停并记录阻塞指纹，不能以重试取代根因确认。

### [Vercel 项目绑定误判与生产浏览器验收缺口（2026-09-01）](./2026-09-01-vercel-project-binding-production-browser-closure.md)

- 适用场景：多 Vercel 项目 monorepo 中，数据库环境变量被误判为缺失，或只完成本地/Preview/API 验证而未完成 Git-triggered Production 与真实浏览器验收。
- 关键约束：先核对 `.vercel/project.json` 和目标项目，再执行 `vercel env ls`；以同一 Git SHA 的 Production Ready 日志和有头 Agent Browser 的页面/API/来源/停止证据组成闭环，禁止把部分流式状态包装成完整回答成功。**2026-11-11 起文档站现行生产为 Worker `small-alice-web-docs`；Vercel Git-triggered Production 与 `vercel env` 核对仅适用于回滚，现行应以 GitHub Actions 日志与 `https://drill.ruan-cat.com` 验收闭环。**

### [冗余 main-sync worktree 遗留事故与纠偏（2026-09-02）](./2026-09-02-redundant-main-sync-worktree.md)

- 适用场景：agent 创建「临时」git worktree/分支/目录等设施后未清理，或后续会话把一次性绕路 workaround 当作既定流程复用。
- 关键约束：agent 自建临时资源必须同会话清理；发布 main 一律 `git push origin dev:main`（先确认 fast-forward），禁止重建 main 同步 worktree；写入 memorix 时区分「最优解」与「历史遗留」。

### [ai-vue-doc 本地 dev 多层叠加故障修复（2026-09-05）](./2026-09-05-ai-vue-doc-local-dev-fix.md)

- 适用场景：shadcn-docs-nuxt 站点 dev 启动即崩、SSR 全站 500/404-UI、客户端不水合且 console 无错；或 h3 v1/v2 混世、`.client` 插件依赖未被 optimizeDeps 预构建。
- 关键约束：catch-all 路由会把 404 渲染成 HTTP 200，验证必须断言内容；h3 裸导入未声明用 `packageExtensions` 注入而非全局 override；`.client` 插件的依赖树用 `optimizeDeps.include`（嵌套 `>` 语法）显式纳入；浏览器无错不水合时用 `#__nuxt.__vue_app__` + 动态 import entry 抓真实 SyntaxError。

### [ai-rag sync-runs 生产 500：reserved executor stub 与直连查询失配（2026-10-16）](./2026-10-16-ai-rag-sync-runs-reserved-executor-500.md)

- 适用场景：给 `SyncSqlExecutor` 等带「显式抛错 stub」契约的执行器替换注入实现、或给同步服务新增查询方法时；也适用于「单测全绿但生产稳定 500」的排查分流。
- 关键约束：reserved executor 契约是一切 SQL 必须先 `reserve()`，新增方法默认直连 `execute()` 必炸；真实服务与真实 executor 的组合必须有拼装级测试；503（未装配）与 500（执行抛错）的分界是首个可信分流信号。

### [bumpp --dry-run 不存在导致误发版并推送远端（2026-11-02）](./2026-11-02-bumpp-dry-run-not-a-dry-run.md)

- 适用场景：执行发版工具链的"只读校验/dry-run" 命令，尤其是引用技能文档里的 `bumpp --dry-run`；或工作树中存在他人并发改动时运行会提交全部跟踪文件的命令。
- 关键约束：bumpp 没有 `--dry-run`/`--no-commit`/`--no-push`，未知 flag 被静默忽略且 `--commit`/`--push` 默认为 true，加 `--yes` 等于直接发布；发版命令前必须先 `--help` 核实 flag，只读校验统一用 `relizy-runner ... --dry-run`。

### [AI 聊天面板发送按钮 disabled：生产 Shadow DOM 真故障与本地合成输入假信号（2026-11-02）](./2026-11-02-chat-sender-shadow-dom-disabled.md)

- 适用场景：`container-with-shadow` 变体下 XSender 输入失效/按钮恒 disabled；或只在本地已修复配置上验证就判定生产现象真假；或依赖合成输入判断输入类故障。
- 关键约束：本地验收必须对齐生产 variant 与构建产物；判定输入故障前先做真人物理键盘基线；探针用 `getSender().constructor.version` 与 `senderState.isEmpty`，`exposed.getPlugin()` 恒返回内联副本不能用来证伪；agent-browser 必须在单次 `batch` 内完成 open→交互→取证，跨命令标签页会漂移成 `about:blank`。

### [未读 Nitro 官方文档就手写环境变量加载（2026-11-29）](./2026-11-29-nitro-env-skip-official-docs.md)

- 适用场景：框架本地环境变量、启动脚本或配置引导「看起来缺一个加载器」时，先写 `node --import`、`parseEnv` 或 `argv` 嗅探。
- 关键约束：先读该版本官方文档和同名示例；示例没有解析器就不要自造。Nitro 项目根是包目录，`.env` / `.env.local` 放在 `nitro.config.ts` 旁边，由 `nitro dev` 自己加载。

## 项目约定

仅在用户明确要求同步项目指令时更新根级 `CLAUDE.md`、`AGENTS.md`、`GEMINI.md`。仅查阅时不写入，外部记忆另需授权。

## 中断后续做

先核对同日期、同名案例和已有链接。原文一致时只补缺失的索引，内容冲突时保留双方，核实后再继续。
