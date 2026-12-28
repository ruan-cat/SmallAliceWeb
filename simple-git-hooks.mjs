/**
 * @filename: simple-git-hooks.mjs
 * @description 配置 simple-git-hooks 的 git 钩子。
 *
 * 每次修改该文件后，在主工作区执行 init-prettier-git-hooks 技能目录里的
 * `scripts/install-simple-git-hooks.mjs`。不要把该脚本复制进本仓库。
 * linked worktree 不要在这里安装钩子。
 *
 * post-commit 使用 index blob 写回仅行尾差异。禁止改回 `git restore --worktree`：
 * Git 认为文件干净时，restore 不会改掉盘上的 CRLF。
 */
export default {
	/**
	 * @see https://juejin.cn/post/7381372081915166739#heading-8
	 * @see https://fabric.modyqyw.top/zh-Hans/guide/git/commitlint.html#%E6%95%B4%E5%90%88-simple-git-hooks
	 */
	"commit-msg": 'pnpm exec commitlint --edit "${1}"',
	"pre-commit":
		"node scripts/check-links.mjs && GIT_NOGLOB_PATHSPECS=1 pnpm exec lint-staged --config ./lint-staged.config.js --concurrent false",

	/**
	 * post-commit：提交完成后，将本次提交涉及的、且工作区内容与 HEAD 实质一致
	 * （唯一差异是 CRLF/LF 行尾）的文件从 index（LF）写回工作区，
	 * 修复 Windows 上 AI 编辑器（Cursor / Claude Code 等）使用 CRLF 写文件后
	 * 残留在工作区的"幽灵 git modified"。
	 *
	 * 安全语义：仅还原"幽灵"文件，绝不覆盖真实未提交改动。
	 * 逐文件用 `git diff --ignore-cr-at-eol --quiet` 判定——exit=0 才用
	 * `git cat-file blob` 把 index（LF）写回工作区；exit=1 表示工作区存在真实未提交改动，
	 * 跳过并打印警告（2026-11-30 事故：旧实现无条件 restore HEAD~1..HEAD 全部 ACMR 文件，
	 * 曾静默覆盖另一会话未提交的 workflow 修复）。`git restore --worktree` 在 Git
	 * 认为文件干净时不会改掉盘上的 CRLF。
	 */
	"post-commit":
		'git diff HEAD~1..HEAD --diff-filter=ACMR --name-only -z 2>/dev/null | xargs -0 -I{} sh -c \'f="$1"; git diff --ignore-cr-at-eol --quiet -- "$f" || { echo "[post-commit] skip(含未提交改动): $f" >&2; exit 0; }; tmp=$(mktemp) || exit 0; git cat-file blob ":$f" > "$tmp" || { rm -f "$tmp"; exit 0; }; cmp -s "$tmp" "$f" || { mv "$tmp" "$f"; git update-index --refresh -- "$f" >/dev/null 2>&1; }; rm -f "$tmp"\' _ {} || true',
};
