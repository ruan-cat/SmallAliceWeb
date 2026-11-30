/**
 * @filename: simple-git-hooks.mjs
 * @description 配置 simple-git-hooks 的 git 钩子。
 *
 * 每次修改该文件后 务必执行一次 `npx simple-git-hooks` 命令
 * 否则这些钩子不会生效
 */
export default {
	/**
	 * @see https://juejin.cn/post/7381372081915166739#heading-8
	 * @see https://fabric.modyqyw.top/zh-Hans/guide/git/commitlint.html#%E6%95%B4%E5%90%88-simple-git-hooks
	 */
	"commit-msg": "npx --no-install commitlint --edit ${1}",
	"pre-commit": "npx lint-staged",

	/**
	 * post-commit：提交完成后，将本次提交涉及的、且工作区内容与 HEAD 实质一致
	 * （唯一差异是 CRLF/LF 行尾）的文件从 index（LF）写回工作区，
	 * 修复 Windows 上 AI 编辑器（Cursor / Claude Code 等）使用 CRLF 写文件后
	 * 残留在工作区的"幽灵 git modified"。
	 *
	 * 安全语义：仅还原"幽灵"文件，绝不覆盖真实未提交改动。
	 * 逐文件用 `git diff --ignore-cr-at-eol --quiet` 判定——exit=0 表示工作区与 HEAD
	 * 内容实质相同（仅行尾差异），此时 restore 是安全的幂等操作；exit=1 表示工作区
	 * 存在真实未提交改动，跳过并打印警告（2026-11-30 事故：旧实现无条件 restore
	 * HEAD~1..HEAD 全部 ACMR 文件，曾静默覆盖另一会话未提交的 workflow 修复）。
	 */
	"post-commit":
		'git diff HEAD~1..HEAD --diff-filter=ACMR --name-only -z 2>/dev/null | xargs -0 -I{} sh -c \'git diff --ignore-cr-at-eol --quiet -- "$1" 2>/dev/null && git restore --worktree -- "$1" 2>/dev/null || echo "[post-commit] skip(含未提交改动): $1"\' _ {} 2>/dev/null || true',
};
