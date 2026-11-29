# 2026-11-29 未读 Nitro 官方文档就手写环境变量加载

## 1. 问题现象

`packages/ai-rag-api` 在本地 `nitro dev` 读不到仓库根 `.env.local`，模型钥匙会退回注册表。随后出现两版自造加载器：`package.json` 用 `node --import ./scripts/load-root-env.mjs` 抢在 CLI 前面灌环境变量；用户指出后，又改成在 `nitro.config.ts` 里用 `process.argv.includes("dev")` 配合 `node:util.parseEnv` 手写 `loadRootEnvForDev`。用户看着这段代码指出它不优雅，并要求先看 Nitro v3 官方文档和示例仓库。

## 2. 实际根因

低质量代码的根因是动手前没有读官方文档和对应示例。Nitro 在解析配置时已经会加载项目目录里的 `.env` 与 `.env.local`，示例 [`examples/runtime-config`](https://github.com/nitrojs/nitro/tree/main/examples/runtime-config) 的 `nitro.config.ts` 只声明 `runtimeConfig` 默认值，同目录放 `.env`，运行时用 `useRuntimeConfig()` 读取被 `NITRO_` 覆盖的值。本包的 Nitro 项目根是 `packages/ai-rag-api`，仓库根那份 `.env.local` 不在它的加载范围内。这是文件放错目录，不是缺一个解析器。

## 3. 关键误导点

「Nitro 默认只扫本包目录」被当成必须自写加载器的理由。`node --import` 和配置文件顶部的 `parseEnv` 都像是在补这个缺口，实际上都绕开了框架已经做完的事。第一条打破这个假设的信号是用户贴出的 `loadRootEnvForDev` 截图，并追问官方文档与示例仓库；在此之前没有打开 [配置文档的 Local development](https://nitro.build/docs/configuration) 和示例仓库。

## 4. 有效修复

删掉 `scripts/load-root-env.mjs` 和 `nitro.config.ts` 里的手写加载。`dev` 脚本回到 `nitro dev`。配置只保留 `runtimeConfig` 声明。本机把 `packages/ai-rag-api/.env.local` 硬链接到仓库根 `.env.local`，让 Nitro 按官方路径读到同一份文件。符号链接在这台 Windows 上需要管理员权限，所以用了硬链接。`.gitignore` 的 `.env*` 继续忽略该文件，密钥不入库。

这次属于启动前置准备：框架已有 dotenv 加载时，补的是文件位置，不是再写一套解析。

## 5. 验证方式

安装版本是 Nitro `3.0.260610-beta`。用它自己的 `loadOptions` 做了两次独立进程核对，只记录键是否存在，不打印值：

- `dev: true` 时，`NITRO_DATABASE_URL`、`NITRO_EMBEDDING_MODEL`、`NITRO_OPENAI_API_KEY`、`NITRO_CLOUDFLARE_API_TOKEN` 均为有值。
- `dev: false` 时这四个键均为空。

该安装版本只在 dev 时加载 `.env` / `.env.local`。网站文档还写了 `nitro build` 也会加载；以本仓库已安装源码为准，构建不读这份文件。生产仍由 Worker 注入 `NITRO_*`。

## 6. 后续约束

给已有框架补环境变量、启动或配置引导之前，先读该版本的官方文档和同名示例仓库。示例里没有解析器，就不要加 `parseEnv`、`node --import` 或 `argv` 嗅探。monorepo 里先确认 Nitro 的项目根是包目录还是仓库根，再决定 `.env.local` 放在哪。本仓库密钥只留在仓库根 `.env.local`；包目录那份是同一文件的硬链接，不要复制出第二份密钥，也不要把它提交进 git。
