<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";

/**
 * 单层分组模型菜单。不发请求，选择与重试都交给宿主。
 */
interface ModelOption {
	id: string;
	label: string;
	model: string;
	group?: string;
	pending?: boolean;
}

const props = withDefaults(
	defineProps<{
		models?: ModelOption[];
		selectedId?: string;
		errorMessage?: string;
		loading?: boolean;
	}>(),
	{
		models: () => [],
		selectedId: "",
		errorMessage: "",
		loading: false,
	},
);

const emit = defineEmits<{
	select: [id: string];
	retry: [];
}>();

const open = ref(false);
const query = ref("");
const activeId = ref("");
const menuRef = ref<HTMLElement | null>(null);
const rootRef = ref<HTMLElement | null>(null);

const visible = computed(() => props.models.length > 0 || Boolean(props.errorMessage) || props.loading);
const showSearch = computed(() => props.models.length > 4);

const filtered = computed(() => {
	const keyword = query.value.trim();
	if (!showSearch.value || keyword.length === 0) return props.models;
	return props.models.filter((item) => item.label.includes(keyword));
});

const groups = computed(() => {
	const buckets = new Map<string, ModelOption[]>();
	for (const item of filtered.value) {
		const name = item.group?.trim() || "模型";
		const list = buckets.get(name) ?? [];
		list.push(item);
		buckets.set(name, list);
	}
	return [...buckets.entries()].map(([name, items]) => ({ name, items }));
});

const enabled = computed(() => filtered.value.filter((item) => !item.pending));

function openMenu() {
	open.value = true;
	query.value = "";
	activeId.value = enabled.value.some((item) => item.id === props.selectedId)
		? props.selectedId
		: (enabled.value[0]?.id ?? "");
	void nextTick(() => {
		menuRef.value?.focus();
	});
}

function closeMenu(returnFocus: boolean) {
	open.value = false;
	if (!returnFocus) return;
	const composer = document.querySelector<HTMLElement>("[data-ai-chat-composer]");
	const field = composer?.querySelector<HTMLElement>("textarea, [contenteditable='true']");
	(field ?? composer)?.focus();
}

/** 事件目标是否还在选择器内部。搜索框获焦不算离开。 */
function isInside(target: EventTarget | null) {
	return target instanceof Node && Boolean(rootRef.value?.contains(target));
}

/** 点到选择器外面时收起，不把焦点抢回输入框。 */
function onDocumentMouseDown(event: MouseEvent) {
	if (!open.value || isInside(event.target)) return;
	closeMenu(false);
}

/** 焦点离开整个选择器时收起。未选择也要收。 */
function onFocusOut(event: FocusEvent) {
	if (!open.value || isInside(event.relatedTarget)) return;
	closeMenu(false);
}

onMounted(() => {
	document.addEventListener("mousedown", onDocumentMouseDown);
});

onBeforeUnmount(() => {
	document.removeEventListener("mousedown", onDocumentMouseDown);
});

function choose(id: string) {
	const item = props.models.find((entry) => entry.id === id);
	if (!item || item.pending) return;
	emit("select", id);
	closeMenu(true);
}

function move(step: number) {
	const ids = enabled.value.map((item) => item.id);
	if (ids.length === 0) return;
	const current = Math.max(0, ids.indexOf(activeId.value));
	activeId.value = ids[(current + step + ids.length) % ids.length] ?? ids[0];
}

function onKeydown(event: KeyboardEvent) {
	if (event.key === "ArrowDown" || event.key === "ArrowUp") {
		event.preventDefault();
		move(event.key === "ArrowDown" ? 1 : -1);
		return;
	}
	if (event.key === "Enter") {
		event.preventDefault();
		if (activeId.value) choose(activeId.value);
		return;
	}
	if (event.key === "Escape") {
		event.preventDefault();
		closeMenu(true);
	}
}
</script>

<template>
	<div v-if="visible" ref="rootRef" class="ai-model-select" @focusout="onFocusOut">
		<button
			type="button"
			class="ai-model-select__trigger"
			:style="{ fontSize: '13px', lineHeight: '20px' }"
			:aria-expanded="open"
			@click="open ? closeMenu(false) : openMenu()"
			@keydown="open && onKeydown($event)"
		>
			<span class="ai-model-select__label">{{
				models.find((item) => item.id === selectedId)?.label || "当前模型"
			}}</span>
			<svg class="ai-model-select__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
				<path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
		</button>
		<Transition name="ai-model-select-menu">
			<div v-if="open" ref="menuRef" class="ai-model-select__menu" tabindex="-1" @keydown="onKeydown">
				<div v-if="showSearch" class="ai-model-select__search-wrap">
					<input
						v-model="query"
						class="ai-model-select__search"
						type="search"
						placeholder="搜索模型"
						aria-label="搜索模型"
					/>
				</div>
				<div class="ai-model-select__scroll">
					<p v-if="errorMessage" class="ai-model-select__error" role="alert">
						{{ errorMessage }}
						<button type="button" class="ai-model-select__retry" @click="emit('retry')">重试</button>
					</p>
					<section v-for="group in groups" :key="group.name">
						<h3 class="ai-model-select__group">{{ group.name }}</h3>
						<button
							v-for="item in group.items"
							:key="item.id"
							type="button"
							class="ai-model-select__option"
							:data-id="item.id"
							:data-active="item.id === activeId ? 'true' : undefined"
							:aria-selected="item.id === selectedId ? 'true' : 'false'"
							:aria-disabled="item.pending ? 'true' : 'false'"
							:style="{ minHeight: '34px' }"
							@click="choose(item.id)"
						>
							{{ item.label }}
							<span v-if="item.pending" class="ai-model-select__dot" aria-hidden="true" />
							<span v-else-if="item.id === selectedId" class="ai-model-select__check" aria-hidden="true">✓</span>
						</button>
					</section>
				</div>
			</div>
		</Transition>
	</div>
</template>
