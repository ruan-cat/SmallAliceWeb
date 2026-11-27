<script setup lang="ts">
import type { AiChatEmits, AiChatProps } from "./types";
import { useBrandTheme } from "../../composables/useBrandTheme";
import {
	DOCK_DEFAULT,
	canResizeDock,
	dragDockWidth,
	keyboardDockWidth,
	maxDockWidth,
	releaseDockWidth,
} from "../../composables/useDockResize";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import AiChat from "./AiChat.vue";

const props =
	defineProps<
		Pick<
			AiChatProps,
			| "messages"
			| "isResponding"
			| "errorMessage"
			| "brandTheme"
			| "variant"
			| "customComponents"
			| "exampleQuestions"
			| "introMessage"
			| "messageActions"
			| "feedbackOptions"
			| "onChatEvent"
			| "models"
			| "selectedModelId"
			| "modelsError"
			| "modelsLoading"
			| "headerTitle"
			| "headerStatus"
		>
	>();
const emit = defineEmits<AiChatEmits>();
const isMounted = ref(false);
const isOpen = ref(false);
const isResizing = ref(false);
const dockWidth = ref(DOCK_DEFAULT);
const workspaceWidth = ref(1200);
const prefersReducedMotion = ref(false);

/** 品牌主题上下文：trigger 与 dock header 位于 .ai-chat 作用域之外（靠 --ai-chat-* 兜底取色），在其根部绑定 cssVars 使变量作用域覆盖整个悬浮组件。 */
const { cssVars } = useBrandTheme(props.brandTheme);

/** 把当前面板宽度写到文档根，供文档列留白读取。 */
function syncDockWidthVar() {
	if (typeof document === "undefined") return;
	if (!isOpen.value) {
		document.documentElement.style.removeProperty("--ai-chat-dock-width");
		return;
	}
	const width = canResizeDock(workspaceWidth.value) ? `${dockWidth.value}px` : "100%";
	document.documentElement.style.setProperty("--ai-chat-dock-width", width);
}

/** 在客户端挂载后启用悬浮入口，避免服务端渲染不一致。 */
onMounted(() => {
	isMounted.value = true;
	workspaceWidth.value = window.innerWidth;
	prefersReducedMotion.value =
		typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	window.addEventListener("resize", onWindowResize);
	syncDockWidthVar();
});

onBeforeUnmount(() => {
	window.removeEventListener("resize", onWindowResize);
	document.documentElement.style.removeProperty("--ai-chat-dock-width");
});

watch([isOpen, dockWidth, workspaceWidth], syncDockWidthVar);

/** 跟随窗口更新窄屏判断。 */
function onWindowResize() {
	workspaceWidth.value = window.innerWidth;
}

/** 切换对话 dock 的显示状态。 */
function toggleDock() {
	isOpen.value = !isOpen.value;
}

/** 关闭对话 dock。 */
function closeDock() {
	isOpen.value = false;
}

/** 左缘拖拽。窄屏不响应。 */
function onHandlePointerDown(event: PointerEvent) {
	if (!canResizeDock(workspaceWidth.value) || event.button !== 0) return;
	const handle = event.currentTarget as HTMLElement;
	const startX = event.clientX;
	const startWidth = dockWidth.value;
	isResizing.value = true;
	handle.setPointerCapture(event.pointerId);

	/** 跟手，越界时按原型橡皮筋衰减。 */
	function onMove(moveEvent: PointerEvent) {
		dockWidth.value = dragDockWidth(startWidth, startX - moveEvent.clientX, workspaceWidth.value);
	}

	/** 松手后回到允许区间。 */
	function onUp() {
		dockWidth.value = releaseDockWidth(dockWidth.value, workspaceWidth.value);
		isResizing.value = false;
		handle.removeEventListener("pointermove", onMove);
		handle.removeEventListener("pointerup", onUp);
		handle.removeEventListener("pointercancel", onUp);
	}

	handle.addEventListener("pointermove", onMove);
	handle.addEventListener("pointerup", onUp);
	handle.addEventListener("pointercancel", onUp);
}

/** 分隔条方向键：左加宽，右变窄。 */
function onHandleKeydown(event: KeyboardEvent) {
	if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
	event.preventDefault();
	dockWidth.value = keyboardDockWidth(dockWidth.value, event.key, event.shiftKey, workspaceWidth.value);
}
</script>

<template>
	<div
		v-if="isMounted"
		class="ai-chat-floating-button"
		:class="{ 'ai-chat-floating-button--open': isOpen }"
		:style="cssVars"
	>
		<aside
			v-if="isOpen"
			id="ai-chat-floating-button-dock"
			class="ai-chat-floating-button__dock"
			:class="{ 'ai-chat-floating-button__dock--resizing': isResizing }"
			role="region"
			aria-label="文档助手"
			:style="{
				width: canResizeDock(workspaceWidth) ? `${dockWidth}px` : '100%',
				transition: isResizing || prefersReducedMotion ? 'none' : 'width 320ms cubic-bezier(0.32, 0.72, 0, 1)',
			}"
		>
			<button
				v-if="canResizeDock(workspaceWidth)"
				type="button"
				class="ai-chat-dock__handle"
				role="separator"
				aria-orientation="vertical"
				aria-label="调整对话面板宽度"
				:aria-valuenow="dockWidth"
				:aria-valuemin="320"
				:aria-valuemax="maxDockWidth(workspaceWidth)"
				@pointerdown="onHandlePointerDown"
				@keydown="onHandleKeydown"
			>
				<span class="ai-chat-dock__grip" aria-hidden="true"></span>
			</button>
			<div class="ai-chat-floating-button__dock-shell">
				<header class="ai-chat-floating-button__header">
					<div class="ai-chat-floating-button__title-group">
						<h2 class="ai-chat-floating-button__title">{{ props.headerTitle ?? "AI 对话" }}</h2>
						<p v-if="props.headerStatus" class="ai-chat-floating-button__status">
							<span class="ai-chat-floating-button__status-dot" aria-hidden="true"></span>
							{{ props.headerStatus }}
						</p>
					</div>
					<button type="button" class="ai-chat-floating-button__close" aria-label="关闭 AI 对话" @click="closeDock">
						<span aria-hidden="true">×</span>
					</button>
				</header>
				<AiChat
					mode="external"
					:brand-theme="props.brandTheme"
					:messages="props.messages"
					:is-responding="props.isResponding"
					:error-message="props.errorMessage"
					:variant="props.variant"
					:custom-components="props.customComponents"
					:example-questions="props.exampleQuestions"
					:intro-message="props.introMessage"
					:message-actions="props.messageActions"
					:feedback-options="props.feedbackOptions"
					:on-chat-event="props.onChatEvent"
					:models="props.models"
					:selected-model-id="props.selectedModelId"
					:models-error="props.modelsError"
					:models-loading="props.modelsLoading"
					@send="emit('send', $event)"
					@stop="emit('stop')"
					@clear-error="emit('clear-error')"
					@feedback="emit('feedback', $event)"
					@select-model="emit('select-model', $event)"
					@retry-models="emit('retry-models')"
				>
					<template #notification-control>
						<slot name="notification-control" />
					</template>
				</AiChat>
			</div>
		</aside>

		<button
			type="button"
			class="ai-chat-floating-button__trigger"
			:aria-expanded="isOpen"
			aria-controls="ai-chat-floating-button-dock"
			:aria-label="isOpen ? '关闭 AI 对话' : '打开 AI 对话'"
			@click="toggleDock"
		>
			<span class="ai-chat-floating-button__trigger-mark" aria-hidden="true">AI</span>
			<span class="ai-chat-floating-button__trigger-text">AI 对话</span>
		</button>
	</div>
</template>
