import { afterEach, describe, expect, test } from "vitest";
import { createApp, h, nextTick, type App } from "vue";
import AiModelSelect from "../components/ai-chat/parts/AiModelSelect.vue";

/**
 * 模型菜单契约。组件尚未实现时，本文件应能被 vitest 收集，且用例失败。
 *
 * 触发器：`.ai-model-select__trigger`，字号 13px，行高 20px。
 * 菜单：`.ai-model-select__menu`。搜索框：`.ai-model-select__search`，仅扁平候选大于 4 时出现。
 * 分组标题：`.ai-model-select__group`。无 group 字段时只有一个标题「模型」。
 * 选项：`.ai-model-select__option`。选中项含 `.ai-model-select__check`，且没有 `data-highlight`。
 * 占位项：`aria-disabled="true"`，含 `.ai-model-select__dot`，点击不发出 select。
 * 错误：`.ai-model-select__error` 与按钮「重试」，点击发出 retry。
 * 关闭后焦点回到同文档中的 `[data-ai-chat-composer]`。
 */

const mountedApps: App[] = [];

interface ModelOption {
	id: string;
	label: string;
	model: string;
	group?: string;
	pending?: boolean;
}

function mountSelect(props: Record<string, unknown>, listeners: Record<string, (...args: unknown[]) => void> = {}) {
	const composer = document.createElement("textarea");
	composer.setAttribute("data-ai-chat-composer", "");
	document.body.append(composer);
	const host = document.createElement("div");
	document.body.append(host);
	const app = createApp({
		render: () => h(AiModelSelect, { ...props, ...listeners }),
	});
	app.mount(host);
	mountedApps.push(app);
	return { host, composer };
}

/** 等 Vue Transition 的双帧回调结束。测试环境没有过渡时长时，节点在第二帧移除。 */
async function flushMotion() {
	await new Promise((resolve) => {
		requestAnimationFrame(() => requestAnimationFrame(resolve));
	});
	await nextTick();
}

afterEach(() => {
	for (const app of mountedApps.splice(0)) app.unmount();
	document.body.innerHTML = "";
});

function options(count: number, pendingIndex = -1): ModelOption[] {
	return Array.from({ length: count }, (_, index) => ({
		id: `m${index + 1}`,
		label: `模型${index + 1}`,
		model: `model-${index + 1}`,
		pending: index === pendingIndex,
	}));
}

describe("AiModelSelect", () => {
	test("没有候选、没有错误、不在加载时不渲染触发器", async () => {
		const { host } = mountSelect({ models: [], selectedId: "" });
		await nextTick();
		expect(host.querySelector(".ai-model-select__trigger")).toBeNull();
	});

	test("候选大于 4 时菜单含搜索框，输入后只保留匹配项", async () => {
		const { host } = mountSelect({ models: options(5), selectedId: "m1" });
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		const search = host.querySelector<HTMLInputElement>(".ai-model-select__search");
		expect(search).not.toBeNull();
		search!.value = "模型5";
		search!.dispatchEvent(new Event("input"));
		await nextTick();
		const labels = [...host.querySelectorAll(".ai-model-select__option")].map((node) => node.textContent);
		expect(labels.some((text) => text?.includes("模型5"))).toBe(true);
		expect(labels.some((text) => text?.includes("模型1"))).toBe(false);
	});

	test("候选等于 4 时不显示搜索框", async () => {
		const { host } = mountSelect({ models: options(4), selectedId: "m1" });
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		expect(host.querySelector(".ai-model-select__search")).toBeNull();
		expect(host.querySelectorAll(".ai-model-select__option")).toHaveLength(4);
	});

	test("没有分组字段时只有一个分组标题「模型」", async () => {
		const { host } = mountSelect({ models: options(2), selectedId: "m1" });
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		const groups = [...host.querySelectorAll(".ai-model-select__group")].map((node) => node.textContent?.trim());
		expect(groups).toEqual(["模型"]);
	});

	test("选中项有行尾勾且没有底色标记", async () => {
		const { host } = mountSelect({ models: options(2), selectedId: "m2" });
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		const selected = host.querySelector('.ai-model-select__option[aria-selected="true"]');
		expect(selected?.querySelector(".ai-model-select__check")).not.toBeNull();
		expect(selected?.getAttribute("data-highlight")).toBeNull();
	});

	test("占位行显示圆点且不可选", async () => {
		const selected: string[] = [];
		const { host } = mountSelect(
			{ models: options(2, 0), selectedId: "m2" },
			{ onSelect: (id: unknown) => selected.push(String(id)) },
		);
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		const pending = host.querySelector<HTMLElement>('.ai-model-select__option[aria-disabled="true"]');
		expect(pending?.querySelector(".ai-model-select__dot")).not.toBeNull();
		pending?.click();
		await nextTick();
		expect(selected).toEqual([]);
	});

	test("目录失败时菜单内有错误条和重试", async () => {
		const retried: number[] = [];
		const { host } = mountSelect(
			{ models: [], selectedId: "", errorMessage: "模型列表加载失败" },
			{ onRetry: () => retried.push(1) },
		);
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		expect(host.querySelector(".ai-model-select__error")?.textContent).toContain("模型列表加载失败");
		host.querySelector<HTMLButtonElement>(".ai-model-select__retry")?.click();
		expect(retried).toEqual([1]);
	});

	test("方向键跳过占位行，Enter 确认高亮项并关闭，Esc 把焦点还给输入区", async () => {
		const selected: string[] = [];
		const { host, composer } = mountSelect(
			{ models: options(3, 1), selectedId: "m1" },
			{ onSelect: (id: unknown) => selected.push(String(id)) },
		);
		await nextTick();
		const trigger = host.querySelector<HTMLButtonElement>(".ai-model-select__trigger");
		trigger?.click();
		await nextTick();
		const menu = host.querySelector<HTMLElement>(".ai-model-select__menu");
		expect(document.activeElement).toBe(menu);
		menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
		await nextTick();
		const active = host.querySelector(".ai-model-select__option[data-active='true']");
		expect(active?.getAttribute("data-id")).toBe("m3");
		menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		await nextTick();
		expect(selected).toEqual(["m3"]);
		await flushMotion();
		expect(host.querySelector(".ai-model-select__menu")).toBeNull();
		trigger?.click();
		await nextTick();
		host
			.querySelector(".ai-model-select__menu")
			?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await nextTick();
		expect(document.activeElement).toBe(composer);
	});

	test("输入区是包装层时，Esc 把焦点还给里面的可编辑节点", async () => {
		const composer = document.createElement("div");
		composer.setAttribute("data-ai-chat-composer", "");
		const field = document.createElement("div");
		field.setAttribute("contenteditable", "true");
		composer.append(field);
		document.body.append(composer);
		const host = document.createElement("div");
		document.body.append(host);
		const app = createApp({
			render: () => h(AiModelSelect, { models: options(2), selectedId: "m1" }),
		});
		app.mount(host);
		mountedApps.push(app);
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		host
			.querySelector(".ai-model-select__menu")
			?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await nextTick();
		expect(document.activeElement).toBe(field);
	});

	test("点击外部按钮会收起菜单，且不改当前选择", async () => {
		const selected: string[] = [];
		const outside = document.createElement("button");
		outside.type = "button";
		outside.textContent = "外部";
		document.body.append(outside);
		const { host } = mountSelect(
			{ models: options(5), selectedId: "m1" },
			{
				onSelect: (id: unknown) => selected.push(String(id)),
			},
		);
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		expect(host.querySelector(".ai-model-select__menu")).not.toBeNull();
		outside.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		await flushMotion();
		expect(host.querySelector(".ai-model-select__menu")).toBeNull();
		expect(selected).toEqual([]);
		expect(host.querySelector(".ai-model-select__label")?.textContent).toContain("模型1");
	});

	test("点在搜索框内不收起菜单", async () => {
		const { host } = mountSelect({ models: options(5), selectedId: "m1" });
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		const search = host.querySelector<HTMLInputElement>(".ai-model-select__search");
		search?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		host
			.querySelector(".ai-model-select")
			?.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: search }));
		await nextTick();
		expect(host.querySelector(".ai-model-select__menu")).not.toBeNull();
	});

	test("焦点离开选择器时收起菜单", async () => {
		const { host } = mountSelect({ models: options(2), selectedId: "m1" });
		await nextTick();
		host.querySelector<HTMLButtonElement>(".ai-model-select__trigger")?.click();
		await nextTick();
		const outside = document.createElement("button");
		document.body.append(outside);
		host
			.querySelector(".ai-model-select")
			?.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }));
		await flushMotion();
		expect(host.querySelector(".ai-model-select__menu")).toBeNull();
	});

	test("触发器字号与选项最小高度符合密度", async () => {
		const { host } = mountSelect({ models: options(1), selectedId: "m1" });
		await nextTick();
		const trigger = host.querySelector<HTMLElement>(".ai-model-select__trigger");
		expect(trigger?.style.fontSize).toBe("13px");
		expect(trigger?.style.lineHeight).toBe("20px");
		trigger?.click();
		await nextTick();
		const option = host.querySelector<HTMLElement>(".ai-model-select__option");
		expect(option?.style.minHeight).toBe("34px");
	});
});
