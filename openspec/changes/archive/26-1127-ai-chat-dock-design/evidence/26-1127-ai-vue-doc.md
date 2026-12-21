# 2026-11-27 组件站回归

## 1. 加载

`ai-vue` 已构建。组件站用 `pnpm exec nuxt dev --port 3010` 启动，地址是 `http://127.0.0.1:3010/components/ai-chat`。首页第一次请求超时，这条组件页返回 200。

## 2. 视口

裸 `AiChat` 演示传入三条示例和两个模型。页面上能看到「问这一页」、三条示例，以及输入区左下角的「GPT-5.6 Luna」。触发器左缘与输入区左缘都是 286px，并且位于输入区下方。截图：`c:\Users\pc\AppData\Roaming\Cursor\browser-screenshots\2026-11-27-ai-vue-doc.png`。

这个站点不代替文档站的 dev、preview 和生产验收。
