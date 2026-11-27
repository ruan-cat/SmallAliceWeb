/**
 * 文档助手面板宽度。越界阻力与 designs/ai-chat-widget.html 的 rubberband 一致。
 */

export const DOCK_DEFAULT = 440;
export const DOCK_MIN = 320;

/**
 * 越界后的阻力。拖过最小或最大宽度时，位移按橡皮筋衰减。
 * @param overshoot 越过边界的像素
 * @param dimension 阻力参考长度，原型拖拽使用 160
 */
export function rubberband(overshoot: number, dimension = 160): number {
	const constant = 0.55;
	return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** 当前工作区允许的最大面板宽度。 */
export function maxDockWidth(workspaceWidth: number): number {
	const limit = Math.min(720, Math.floor(workspaceWidth * 0.62));
	return Math.max(DOCK_MIN, limit);
}

/** 工作区窄于 720 时不提供拖拽。 */
export function canResizeDock(workspaceWidth: number): boolean {
	return workspaceWidth >= 720;
}

/** 把宽度收进允许区间。 */
export function clampDock(width: number, workspaceWidth: number): number {
	return Math.min(maxDockWidth(workspaceWidth), Math.max(DOCK_MIN, width));
}

/**
 * 拖拽中的视觉宽度。向左拖为正增量。
 * 窄屏时不改变宽度。
 */
export function dragDockWidth(startWidth: number, deltaX: number, workspaceWidth: number): number {
	if (!canResizeDock(workspaceWidth)) return startWidth;
	const max = maxDockWidth(workspaceWidth);
	let next = startWidth + deltaX;
	if (next < DOCK_MIN) next = DOCK_MIN - rubberband(DOCK_MIN - next, 160);
	else if (next > max) next = max + rubberband(next - max, 160);
	return next;
}

/** 松手后回到边界内。 */
export function releaseDockWidth(visualWidth: number, workspaceWidth: number): number {
	return clampDock(visualWidth, workspaceWidth);
}

/** 分隔条方向键。左加宽，右变窄。窄屏时忽略。 */
export function keyboardDockWidth(
	width: number,
	key: "ArrowLeft" | "ArrowRight",
	shift: boolean,
	workspaceWidth: number,
): number {
	if (!canResizeDock(workspaceWidth)) return width;
	const step = shift ? 48 : 16;
	const next = key === "ArrowLeft" ? width + step : width - step;
	return clampDock(next, workspaceWidth);
}
