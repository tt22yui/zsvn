/**
 * 把焦点送进右栏的提交信息框。
 *
 * 顶部工具行的「提交」按钮与 `Ctrl+K` 原本各开一个提交弹窗（`CommitModal`），
 * 与右栏常驻的提交卡是同一件事的两张脸 —— 用户在两处看到同样的输入框与按钮，
 * 不确定哪一处才是「真的」。现在只剩右栏一处：这两处入口改成把光标送过去。
 *
 * 要跨视图切换（历史视图下右栏是修订详情，没有提交框），所以不能只 `focus()` 一次：
 * `setView('changes')` 之后 React 还没提交 DOM，先排两帧；仍找不到就继续排，
 * 最多 8 帧（约 130ms）后放弃 —— 宁可什么都不做，也不要卡住主线程。
 */
const MAX_ATTEMPTS = 8;

export function focusCommitBox(): void {
  const box = document.querySelector<HTMLTextAreaElement>('.cc-msg textarea');
  if (box === null) {
    return;
  }
  box.scrollIntoView({ block: 'nearest' });
  box.focus({ preventScroll: true });
  const end = box.value.length;
  box.setSelectionRange(end, end);
}

export function focusCommitBoxSoon(attempt = 0): void {
  requestAnimationFrame(() => {
    if (document.querySelector('.cc-msg textarea') === null) {
      if (attempt < MAX_ATTEMPTS) {
        focusCommitBoxSoon(attempt + 1);
      }
      return;
    }
    focusCommitBox();
  });
}
