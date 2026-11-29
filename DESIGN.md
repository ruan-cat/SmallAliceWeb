# 项目设计规格

本文件描述仓库级文档助手右侧面板与模型选择器的**目标视觉与交互**，供后续在 `packages/ai-vue` 与文档站落地时对照。HTML 原型见 [`designs/`](./designs/)。

## 1. 这份规格给谁用

在 [drill.ruan-cat.com](https://drill.ruan-cat.com) 阅读文档时，点右下角助手，页面右侧拉出一块与文档并排的整高面板。文档列变窄但仍可滚动。使用者拖面板左缘改变宽度，在面板里看清当前模型、换成别的模型，并把针对本页的问题发出去。

当前观感偏糙，主要因为模型选择走了 Element Plus 的 `el-segmented`，消息气泡与输入区仍沿用 `vue-element-plus-x` 的默认样式，品牌化只覆盖了主色，圆角、密度、空态与模型菜单都与文档站浅色壳不协调。本规格定义目标皮，供设计与实现共用同一套语言。

## 2. 范围

### 2.1 覆盖

|               覆盖               |
| :------------------------------: |
|           右下角触发器           |
|        右侧整高可拖拽面板        |
| 页头标题，不含「本地助手」状态行 |
|    用户 / 助手消息与参考资料     |
|          空态与示例问题          |
|             停止生成             |
|             回复通知             |
|        可关闭的对话错误条        |
|           输入区与发送           |
|    模型选择（触发器 + 菜单）     |

### 2.2 不覆盖

|                 不覆盖                  |
| :-------------------------------------: |
|    VitePress / 文档站整体外壳与导航     |
|  本仓库生产代码的直接改动（规格先行）   |
|          思考档（Effort）滑杆           |
| 各厂商 Provider Logo 与第三方品牌色拷贝 |

### 2.3 可点击原型

|             文件              |                           说明                           |
| :---------------------------: | :------------------------------------------------------: |
| `designs/ai-chat-widget.html` | 文档列与右侧整高面板：拖宽、消息、空态、输入、模型触发器 |
|  `designs/model-select.html`  |         模型菜单四帧：收起、展开、搜索、目录失败         |

## 3. 仓库里已经有的设计能力

### 3.1 组件导出

`packages/ai-vue` 对外导出：`AiChat`、`AiChatFloatingButton`、`AiModalChat`、`AiSidebarChat`、`SearchResultCard`、`SourceListCard`。隔离样式用的 `AiShadowRoot` 为包内组件，不随主入口导出。

### 3.2 依赖与栈约束

|      能力       |               实现来源               |
| :-------------: | :----------------------------------: |
| 消息列表 / 气泡 | `vue-element-plus-x` 的 `BubbleList` |
|   输入与发送    |  `vue-element-plus-x` 的 `XSender`   |
|  Markdown 渲染  |           `markstream-vue`           |

**实现约束（写进规格，原型为纯 HTML）：**

- 禁止自研气泡 / Markdown 解析器替代上述组件。
- 禁止引入 `@ai-sdk/vue`。
- 禁止与 Tailwind / shadcn AI Elements 混栈进 `ai-vue`。

### 3.3 主题令牌

|    层级    |                                                                                                            说明                                                                                                             |
| :--------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
|  包内默认  |                                        `packages/ai-vue/src/theme/default-theme.ts`：`DEFAULT_BRAND_COLOR` = `#3b82f6`；fallback 深色表面 `surface` `#111318`，文字 `text` `#f4f7fb`                                        |
| 文档站桥接 | `packages/ai-vitepress-plugins/src/client/style.css` 将 `--ai-chat-*-color` 接到 VitePress / Teek：`surface` `#ffffff`，`surface-muted` `#f6f6f7`，`text` `#213547`，`text-muted` `#676e7b`，`border` `rgb(60 60 67 / 12%)` |

### 3.4 样式变体

`variant` 支持 `no-shadow` | `container-with-shadow`。生产文档站壳 `packages/ai-vitepress-plugins/src/client/components/AiChatVitePressShell.vue` 当前使用 `no-shadow`（因 Shadow 与 `XSender` 输入状态不兼容，见包内类型注释）。

### 3.5 组件文档站

`packages/ai-vue-doc` 使用 shadcn-docs-nuxt 壳；路由含 `/`、`/getting-started`、`/components`、`/components/ai-chat`。站点主题变量不等于 `--ai-chat-*`。对话示例为 `components/content/AiChatBasicDemo.vue`（内容中引用为 `AiChatBasicDemo`）。

### 3.6 本地设计技能

|                          技能                          |                                     职责                                      |
| :----------------------------------------------------: | :---------------------------------------------------------------------------: |
| `superdesign`（`.agents/skills/superdesign/SKILL.md`） | 在 Superdesign 画布上做视觉探索、设计系统与多方案对比，产出可对照本规格的草稿 |
|     `21st-ui`（`.agents/skills/21st-ui/SKILL.md`）     | 从 21st.dev 检索或生成 React + Tailwind 组件作参考；**不得**直接迁入 `ai-vue` |

## 4. 参照与取舍

|    点    |                  ZCode                   |       DeepSeek harness       |                        本规格采用                         |
| :------: | :--------------------------------------: | :--------------------------: | :-------------------------------------------------------: |
|   结构   | `ModelConfigSelect.tsx`；Composer 单下拉 | `ModelSelect.tsx` 两级 drill | **单层分组 popover**（近 ZCode Composer，不要两级 drill） |
| 选后菜单 |             选模型后菜单常驻             |       选完关闭并还焦点       |           选完**关闭菜单**，焦点**回到输入框**            |
|   搜索   |             会话切换器无搜索             |     候选大于 4 才出搜索      |                候选 **大于 4** 才显示搜索                 |
| 选中样式 |          （Composer 下拉惯例）           |      选中无底色、行尾勾      |                **选中无底色**、**行尾勾**                 |
|   密度   |                    —                     |   触发器高 28px、13px 字号   |                 触发器密度**照 DeepSeek**                 |
|   错误   |                    —                     |     菜单内错误条 + 重试      |                     **错误条 + 重试**                     |
|  Effort  |                   滑杆                   |              —               |         **不引入**（当前 `AiChat` 无思考档概念）          |
| 品牌资产 |             ProviderLogo 等              |      DeepSeek 图标与色       |               **不拷贝** 两边 logo 与品牌色               |

## 5. 视觉令牌

下表「浅色」为文档站桥接目标，「深色」为 `default-theme` / `index.scss` fallback，「现状」为生产或未落地的差异。

|       令牌        |                        浅色（文档站）                         |  深色（包内 fallback）   |              现状               |
| :---------------: | :-----------------------------------------------------------: | :----------------------: | :-----------------------------: |
|     品牌主色      |           `#3b82f6`（经 `--ai-chat-primary-color`）           |        `#3b82f6`         |           已对齐主色            |
|       表面        |                           `#ffffff`                           |        `#111318`         |   文档站已桥接；包内默认深色    |
|     弱化表面      |                           `#f6f6f7`                           |        `#171a21`         |        已桥接 / fallback        |
|       正文        |                           `#213547`                           |        `#f4f7fb`         |        已桥接 / fallback        |
|     弱化正文      |                           `#676e7b`                           |        `#9aa4b2`         |        已桥接 / fallback        |
|       边框        |                     `rgb(60 60 67 / 12%)`                     | `rgb(255 255 255 / 10%)` |        已桥接 / fallback        |
|     面板圆角      |                       **16px**（目标）                        |     **16px**（目标）     | `.ai-chat` 为 `0.75rem`（12px） |
|     菜单圆角      |                       **12px**（目标）                        |     **12px**（目标）     |             未统一              |
|     控件圆角      |                        **8px**（目标）                        |     **8px**（目标）      |        跟随 `elx-*` 默认        |
|    触发器高度     |                           **28px**                            |         **28px**         |       `el-segmented` 偏高       |
| 触发器字号 / 行高 |                        **13px / 20px**                        |     **13px / 20px**      |             未对齐              |
|   选项最小高度    |                           **34px**                            |         **34px**         |             未对齐              |
|       字体        | 继承宿主；原型 `Segoe UI` / `PingFang SC` / `Microsoft YaHei` |           同左           |             随宿主              |

标记为**目标新增**的圆角与密度令牌，代码中尚未全部落地。

## 6. 右侧面板结构

以下为**目标 DOM 结构示意**，不是当前 `AiChat.vue` 源码；实现时应对齐 `vue-element-plus-x` 与现有 composable，只改外壳与令牌。面板是与文档并排的区域，不是 `aria-modal` 对话框，也不盖一层遮罩。

```vue
<template>
	<div class="ai-chat-workspace">
		<div class="ai-chat-doc">
			<button type="button" class="ai-chat-fab" aria-controls="ai-chat-panel">打开文档助手</button>
		</div>
		<aside class="ai-chat-dock">
			<button
				type="button"
				class="ai-chat-dock__handle"
				role="separator"
				aria-orientation="vertical"
				aria-label="调整对话面板宽度"
			/>
			<div id="ai-chat-panel" class="ai-chat-panel" role="region" aria-label="文档助手">
				<header class="ai-chat-panel__header">文档助手</header>
				<div class="ai-chat-panel__messages">
					<div v-if="messages.length === 0" class="ai-chat-empty">
						<p class="ai-chat-empty__title">问这一页</p>
						<ul class="ai-chat-empty__examples">
							<li>这一页在讲什么</li>
							<li>把步骤列成清单</li>
							<li>这个配置有什么风险</li>
						</ul>
					</div>
					<div
						v-for="m in messages"
						:key="m.id"
						:class="m.role === 'user' ? 'ai-chat-msg--user' : 'ai-chat-msg--assistant'"
					>
						{{ m.content }}
					</div>
				</div>
				<button v-if="isResponding" type="button">停止生成</button>
				<button v-if="canRequestPermission" type="button">开启回复通知</button>
				<p v-else-if="permission === 'granted'">已开启回复通知</p>
				<p v-else-if="permission === 'denied'">已拒绝通知权限，请在浏览器站点设置中手动开启。</p>
				<footer class="ai-chat-panel__composer">
					<textarea placeholder="请输入消息" />
					<div class="ai-chat-panel__composer-bar">
						<button type="button" class="ai-chat-model-trigger">当前模型 ▾</button>
						<button type="submit" :disabled="senderEmpty || disabled">发送</button>
					</div>
				</footer>
			</div>
		</aside>
	</div>
</template>
```

### 6.1 排版与交互要点

|        项        |                                                 规则                                                 |
| :--------------: | :--------------------------------------------------------------------------------------------------: |
|     用户消息     |                 右对齐；背景为抬升底 + 边框；圆角 `12px 12px 4px 12px`；最大宽度 80%                 |
|     助手消息     |                                 左对齐；不重复套 `elx` 默认气泡外盒                                  |
|     输入占位     |                                            「请输入消息」                                            |
| 模型触发器与发送 |                           输入区在上；底栏左侧为模型触发器，右侧为发送按钮                           |
|       发送       |                       空文本时发送不可用（见第 8 节与 `senderState.isEmpty`）                        |
|    面板与文档    |     并排，无遮罩。顶栏贴到助手左缘，文档列再让出滚动条。滚动口从顶栏下缘开始，滚动条不进入标题栏     |
|       页头       |  只保留标题「文档助手」，不展示「本地助手」状态行。高度取主面板顶栏的 `--vp-nav-height`，不另写像素  |
|     回复通知     | 与输入卡片左缘对齐。未授权是「开启回复通知」；已授权是「已开启回复通知」；拒绝后提示去站点设置里打开 |
|     停止生成     |                                   回复进行中显示，点击后中止这一轮                                   |
|     参考资料     |                                       助手消息下方保留来源链接                                       |
|     对话错误     |                    消息区顶部可关闭的错误条，对应 `errorMessage` 与 `clear-error`                    |

### 6.2 宽度拖拽

|    项    |                                                                                                                                   规则                                                                                                                                    |
| :------: | :-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| 默认宽度 |                                                                                                                                   440px                                                                                                                                   |
| 最小宽度 |                                                                                                                                   320px                                                                                                                                   |
| 最大宽度 |                                                                                                                      `min(720px, 工作区宽度的 62%)`                                                                                                                       |
|   拖拽   |                                                                                                           左缘分隔条跟手；越过边界时橡皮筋衰减，松手回到边界内                                                                                                            |
|   键盘   |                                                                                                           分隔条获焦后，左右方向键每次 16px，按住 Shift 为 48px                                                                                                           |
|   窄屏   |                                                                                                               工作区宽小于 720px 时面板占满该列，不提供拖拽                                                                                                               |
| 开关动效 | 打开和收起都是 320ms。打开用 `--ai-chat-ease-out`，收起用它的时间反演 `--ai-chat-ease-in`，避免一开头就把面板甩出画面。面板用透明度加 `translateX(100%)`，文档列右边距用同一段时长和对应曲线让位。拖拽过程中不播过渡。减弱动效时去掉位移，只留 120ms 透明度，边距立即到位 |

### 6.3 文档站已经接上、原型不能丢掉的行为

这些行为来自 `AiChatVitePressShell.vue` 和 `AiChat.vue`，不是新功能。

回复完成时，`useChatCompletionAttention` 把页面标题改成「AI 回复已完成｜小爱丽丝官网」。只有通知权限已是 `granted`，并且页面不可见或窗口不在焦点上，才发送系统通知。标题是「小爱丽丝官网」，正文是「AI 已完成回复，点击返回继续查看。」点通知后关闭通知、聚焦窗口，并还原标题。权限仍是 `default` 时，输入区上方是按钮「开启回复通知」。`granted` 时改成文字「已开启回复通知」。`denied` 时改成「已拒绝通知权限，请在浏览器站点设置中手动开启。」浏览器没有 `Notification` 时，这整块不渲染。

`ai-vue` 里还有反馈按钮和消息操作，但文档站壳没有传入 `feedbackOptions` 和 `messageActions`，当前页面上看不到。原型不把它们画成文档站默认控件。

## 7. 模型选择

### 7.1 触发器

- 位于输入区底栏左侧；发送按钮在底栏右侧。展示当前模型简称与展开指示。
- 视觉：高 28px，13px 字号，行高 20px；圆角 8px；点击打开单层分组 popover。

### 7.2 菜单内容

- **分组**：按目录 / 厂商等单层分组标题分隔选项（非两级 drill）。
- **搜索**：仅当扁平候选数 **大于 4** 时显示搜索框，过滤分组内选项。
- **选中**：当前项无底色高亮，**行尾显示勾**。
- **pending**：加载中或占位候选行用**圆点**代替勾，行不可选。
- **错误**：目录拉取失败时，在菜单内展示**错误条**与**重试**操作，不整块空白。

### 7.3 关闭与焦点

选中新模型后：**关闭 popover**，键盘焦点**回到消息输入框**（`XSender` 内可输入区域）。

### 7.4 键盘

|    键     |         行为         |
| :-------: | :------------------: |
|   `Esc`   | 关闭菜单，焦点回输入 |
| `↑` / `↓` |    在可选行间移动    |
|  `Enter`  | 确认当前高亮项并关闭 |

### 7.5 开合动效

菜单从触发器长出，并沿同一路径收回。目的是让面板和触发器保持空间关系，避免整块突然出现或消失。

|    项    |                                         规则                                          |
| :------: | :-----------------------------------------------------------------------------------: |
|   时长   |                160ms。浮层开合不超过 250ms，面板宽度仍按 6.2 的 320ms                 |
|   曲线   | `--ai-chat-ease-out`：`cubic-bezier(0.23, 1, 0.32, 1)`。进入和离开都用这条强 ease-out |
|   属性   |                只动画 `opacity` 与 `transform`。不动画宽高、边距或定位                |
|   起点   |    透明度 0，`translateY(4px) scale(0.96)`。变换原点在菜单左下，朝向底栏里的触发器    |
|   终点   |                           透明度 1，变换回到无位移、无缩放                            |
|   对称   |      打开和收起使用同一组起点。收起播完才从文档树移除，中途再次打开从当前值折返       |
| 减弱动效 |      `prefers-reduced-motion: reduce` 时去掉位移和缩放，只保留 120ms 透明度变化       |

## 8. 实现约束

- 文档站壳保持 **`variant="no-shadow"`**。在 `XSender` 与 Shadow 选区问题修复并验收前，**不要**把文档站改回 `container-with-shadow`。
- `container-with-shadow` 下 Shadow 内全局 CSS 难以打入宿主；且 Shadow retarget 会导致输入 model 不更新。规格不得假设 Shadow 内可任意覆写 `elx-*`。
- 发送按钮的真实 disabled 条件为 **`senderState.isEmpty || props.disabled`**（`XSender` 内部状态）。设计不得用另一套自绘发送按钮绕过空内容禁用。
- `elx-*` 类名属于 `vue-element-plus-x`：**仅允许**本仓库样式覆盖或包装层，**禁止**改库源码。
- 后续改生产时建议顺序：先调浅色路径的 `--ai-chat-*` 与组件外壳 → 再单独验收**物理键盘输入**与**发送按钮**可用性。
- 锚定在触发器上的浮层必须有对称开合动效，数值以第 7.5 节为准。文档助手面板的开合以第 6.2 节为准：打开用 `--ai-chat-ease-out`，收起用 `--ai-chat-ease-in`。禁止 `scale(0)` 入场，禁止只做出现不做收回，禁止用 CSS 内置 `ease-out` 代替 `--ai-chat-ease-out`。
