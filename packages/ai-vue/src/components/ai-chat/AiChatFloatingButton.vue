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
/** 收起动画播完前保持固定定位，避免面板在离场途中掉回悬浮卡片。 */
const dockLeaving = ref(false);

/** 品牌主题上下文：trigger 与 dock header 位于 .ai-chat 作用域之外（靠 --ai-chat-* 兜底取色），在其根部绑定 cssVars 使变量作用域覆盖整个悬浮组件。 */
const { cssVars } = useBrandTheme(props.brandTheme);

/** 助手打开前，主文档还在视口里滚动。 */
function viewportScrollTop() {
	return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
}

/** 文档站在助手打开后把滚动交给这一列。 */
function documentColumn() {
	const column = document.querySelector(".VPContent");
	return column instanceof HTMLElement ? column : null;
}

/** 宿主样式是否已经锁住视口，改由文档列滚动。 */
function viewportScrollLocked() {
	const style = getComputedStyle(document.documentElement);
	return style.overflowY === "hidden" || style.overflow === "hidden";
}

/** 上一帧助手是否处于“视口已锁、文档列在滚”的状态。 */
let dockScrollLocked = false;
/** 收起让位还没播完时，避免重复排下一帧。 */
let closeReleaseScheduled = false;
/** 让位结束后再撤掉收起标记。 */
let closeMotionTimer = 0;
/** 组件已经卸载，迟到的收起收尾不再改文档。 */
let dockDisposed = false;

/** 取消还没到点的收起收尾。 */
function cancelCloseMotionTimer() {
	if (!closeMotionTimer) return;
	window.clearTimeout(closeMotionTimer);
	closeMotionTimer = 0;
}

/** 样式切换完成后再写入滚动位置，避免写到还没成为滚动口的节点上。 */
function restoreScroll(apply: () => void) {
	requestAnimationFrame(() => requestAnimationFrame(apply));
}

/**
 * 取文档列里靠近阅读线的一块正文。
 * 面板挤窄后上方内容会变高，只抄 scrollTop 会让这块正文滑出视口。
 */
function readingAnchor() {
	const column = document.querySelector(".vp-doc");
	if (!(column instanceof HTMLElement)) return null;
	const line = 140;
	let best: HTMLElement | null = null;
	let bestDistance = Number.POSITIVE_INFINITY;
	for (const node of column.querySelectorAll("h1, h2, h3, p, li, pre")) {
		if (!(node instanceof HTMLElement)) continue;
		const top = node.getBoundingClientRect().top;
		if (top < 48 || top > window.innerHeight - 48) continue;
		const distance = Math.abs(top - line);
		if (distance < bestDistance) {
			best = node;
			bestDistance = distance;
		}
	}
	return best;
}

/** 滚动口切换后，把刚才那块正文拉回原来的视口位置。 */
function pinReadingAnchor(anchor: HTMLElement | null, targetTop: number | null) {
	if (!anchor || targetTop == null) return;
	const delta = anchor.getBoundingClientRect().top - targetTop;
	if (Math.abs(delta) < 1) return;
	if (viewportScrollLocked()) {
		const column = documentColumn();
		if (!column) return;
		column.scrollTop += delta;
		return;
	}
	window.scrollTo(0, viewportScrollTop() + delta);
}

/** 把当前面板宽度写到文档根，并在滚动口切换时交接原来的位置。 */
function syncDockWidthVar() {
	if (typeof document === "undefined") return;
	const column = documentColumn();
	const opening = isOpen.value && !dockScrollLocked;
	const closing = !isOpen.value && dockScrollLocked;
	const anchor = opening || closing ? readingAnchor() : null;
	const anchorTop = anchor ? anchor.getBoundingClientRect().top : null;
	const viewportTop = viewportScrollTop();
	const columnTop = column?.scrollTop ?? 0;
	const locked = viewportScrollLocked();

	if (!isOpen.value) {
		const deferCloseMotion = document.documentElement.dataset.aiChatDockClosing === "";
		if (deferCloseMotion && closing && locked && column) {
			if (closeReleaseScheduled) return;
			closeReleaseScheduled = true;
			const savedColumn = column;
			const savedAnchor = anchor;
			const savedAnchorTop = anchorTop;
			requestAnimationFrame(() => {
				if (dockDisposed || isOpen.value) {
					closeReleaseScheduled = false;
					delete document.documentElement.dataset.aiChatDockClosing;
					return;
				}
				document.documentElement.style.removeProperty("--ai-chat-dock-width");
				restoreScroll(() => {
					if (isOpen.value) return;
					pinReadingAnchor(savedAnchor, savedAnchorTop);
				});
				cancelCloseMotionTimer();
				closeMotionTimer = window.setTimeout(() => {
					closeMotionTimer = 0;
					closeReleaseScheduled = false;
					if (dockDisposed || isOpen.value) return;
					const latestTop = savedColumn.scrollTop;
					delete document.documentElement.dataset.aiChatDockClosing;
					dockScrollLocked = false;
					handoffClosedScroll(savedColumn, latestTop, savedAnchor, savedAnchorTop);
				}, 320);
			});
			return;
		}
		cancelCloseMotionTimer();
		closeReleaseScheduled = false;
		clearDockWidthVar();
	} else {
		cancelCloseMotionTimer();
		closeReleaseScheduled = false;
		delete document.documentElement.dataset.aiChatDockClosing;
		const width = canResizeDock(workspaceWidth.value) ? `${dockWidth.value}px` : "100%";
		document.documentElement.style.setProperty("--ai-chat-dock-width", width);
	}
	dockScrollLocked = isOpen.value && viewportScrollLocked();

	if (opening && column && dockScrollLocked) {
		column.scrollTop = viewportTop;
		pinReadingAnchor(anchor, anchorTop);
		restoreScroll(() => {
			if (!isOpen.value) return;
			pinReadingAnchor(anchor, anchorTop);
		});
		pinAnchorAfterDockMotion(anchor, anchorTop, true);
	}
	if (closing && locked && column) {
		handoffClosedScroll(column, columnTop, anchor, anchorTop);
	}
}

/** 减弱动效或卸载时，占位和收起标记一起撤掉。 */
function clearDockWidthVar() {
	document.documentElement.style.removeProperty("--ai-chat-dock-width");
	delete document.documentElement.dataset.aiChatDockClosing;
}

/** 滚动口交回视口，并在让位结束后再钉一次阅读位置。 */
function handoffClosedScroll(
	column: HTMLElement,
	columnTop: number,
	anchor: HTMLElement | null,
	anchorTop: number | null,
) {
	window.scrollTo(0, columnTop);
	pinReadingAnchor(anchor, anchorTop);
	restoreScroll(() => {
		if (isOpen.value) return;
		pinReadingAnchor(anchor, anchorTop);
	});
	pinAnchorAfterDockMotion(anchor, anchorTop, false);
}

/** 让位动画结束后再钉一次。宽度还在变时，开头钉住的位置会跟着重排漂开。 */
function pinAnchorAfterDockMotion(anchor: HTMLElement | null, anchorTop: number | null, opening: boolean) {
	if (prefersReducedMotion.value) return;
	window.setTimeout(() => {
		if (opening ? !isOpen.value : isOpen.value) return;
		pinReadingAnchor(anchor, anchorTop);
	}, 320);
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
	dockDisposed = true;
	cancelCloseMotionTimer();
	closeReleaseScheduled = false;
	window.removeEventListener("resize", onWindowResize);
	delete document.documentElement.dataset.aiChatDockClosing;
	isOpen.value = false;
	clearDockWidthVar();
});

watch([isOpen, dockWidth, workspaceWidth], syncDockWidthVar);

watch(isResizing, (resizing) => {
	if (typeof document === "undefined") return;
	if (resizing) document.documentElement.dataset.aiChatDockResizing = "";
	else delete document.documentElement.dataset.aiChatDockResizing;
});

/** 跟随窗口更新窄屏判断。 */
function onWindowResize() {
	workspaceWidth.value = window.innerWidth;
}

/** 切换对话 dock 的显示状态。 */
function toggleDock() {
	if (isOpen.value) closeDock();
	else isOpen.value = true;
}

/** 关闭对话 dock。先保住全屏定位和收起曲线，再开始离场。 */
function closeDock() {
	if (!isOpen.value) return;
	dockLeaving.value = true;
	if (typeof document !== "undefined" && !prefersReducedMotion.value) {
		document.documentElement.dataset.aiChatDockClosing = "";
	}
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
		:class="{ 'ai-chat-floating-button--open': isOpen || dockLeaving }"
		:style="cssVars"
	>
		<Transition
			name="ai-chat-dock"
			@before-leave="dockLeaving = true"
			@after-leave="dockLeaving = false"
			@leave-cancelled="dockLeaving = false"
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
		</Transition>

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
