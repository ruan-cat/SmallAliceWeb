/**
 * @filename: lint-staged.config.js
 * @description 用于配置 lint-staged 的配置文件。在 git commit 时自动格式化暂存区的文件。
 * @type {import('lint-staged').Configuration}
 * @see https://github.com/lint-staged/lint-staged/blob/main/README.md#typescript
 */
export default {
	// 两组互斥，防止并发写回。先补正文间距，再按最终文本对齐 Markdown 表格。
	"*.{md,markdown}": ["rumdl fmt --no-cache", "oxfmt --write --no-error-on-unmatched-pattern"],
	"!(*.md|*.markdown)": "oxfmt --write --no-error-on-unmatched-pattern",
};
