import { describe, expect, test } from "vitest";
import {
	DOCK_DEFAULT,
	DOCK_MIN,
	canResizeDock,
	clampDock,
	dragDockWidth,
	keyboardDockWidth,
	maxDockWidth,
	releaseDockWidth,
} from "../composables/useDockResize";

/**
 * 宽度计算契约，公式对齐 designs/ai-chat-widget.html 的 rubberband 与 clampDock。
 * 组件尚未实现时，本文件应被 vitest 收集且用例失败。
 */

describe("useDockResize", () => {
	test("默认宽度是 440", () => {
		expect(DOCK_DEFAULT).toBe(440);
		expect(clampDock(DOCK_DEFAULT, 1200)).toBe(440);
	});

	test("宽度不会低于 320", () => {
		expect(DOCK_MIN).toBe(320);
		expect(clampDock(100, 1200)).toBe(320);
	});

	test("最大宽度是 min(720, 工作区宽度的 62%)", () => {
		expect(maxDockWidth(2000)).toBe(720);
		expect(maxDockWidth(1000)).toBe(620);
		expect(clampDock(900, 1000)).toBe(620);
	});

	test("拖过边界时橡皮筋衰减，松手回到边界内", () => {
		const pulled = dragDockWidth(320, -80, 1200);
		expect(pulled).toBeLessThan(320);
		expect(pulled).toBeGreaterThan(320 - 80);
		expect(releaseDockWidth(pulled, 1200)).toBe(320);

		const max = maxDockWidth(2000);
		const over = dragDockWidth(max, 80, 2000);
		expect(over).toBeGreaterThan(max);
		expect(over).toBeLessThan(max + 80);
		expect(releaseDockWidth(over, 2000)).toBe(max);
	});

	test("方向键每次 16px，按住 Shift 为 48px", () => {
		expect(keyboardDockWidth(440, "ArrowLeft", false, 1200)).toBe(456);
		expect(keyboardDockWidth(440, "ArrowRight", false, 1200)).toBe(424);
		expect(keyboardDockWidth(440, "ArrowLeft", true, 1200)).toBe(488);
		expect(keyboardDockWidth(440, "ArrowRight", true, 1200)).toBe(392);
	});

	test("工作区宽度小于 720 时不能拖，键盘也不改变宽度", () => {
		expect(canResizeDock(719)).toBe(false);
		expect(canResizeDock(720)).toBe(true);
		expect(dragDockWidth(440, 40, 719)).toBe(440);
		expect(keyboardDockWidth(440, "ArrowLeft", true, 719)).toBe(440);
	});
});
