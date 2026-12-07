import { useMemo } from 'react';
import { insertText, withTimeout, type MenuActions, type MenuContext } from '@/lib/context-menu';
import { useContextMenuStore } from '@/lib/context-menu-store';
import { useApp } from '@/store';

/** WebView2 的剪贴板读取既可能被拒绝，也可能一直挂着，所以给个上限。 */
const CLIPBOARD_TIMEOUT_MS = 300;

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** 全选：输入控件走原生 `select()`，可选区走 Range。 */
function selectAllOf(target: HTMLElement): void {
  const field = target as unknown as { select?: () => void; value?: unknown };
  if (typeof field.select === 'function' && typeof field.value === 'string') {
    field.select();
    return;
  }
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(target);
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * 右键菜单的四个动作。
 *
 * 粘贴在 WebView2 里大概率读不到剪贴板（`clipboard-read` 没有授权 UI），所以做成
 * **先试后降级**：300ms 内读到就插入，读不到就提示按 Ctrl+V，并且不抢焦点。
 * 真正的粘贴路径是系统加速键 Ctrl+V，由引擎直接插进焦点元素。
 */
export function useClipboardActions(): MenuActions {
  const pushToast = useApp((state) => state.pushToast);

  return useMemo<MenuActions>(() => {
    const close = (): void => useContextMenuStore.getState().close();
    const contextOf = (): MenuContext | null => useContextMenuStore.getState().ctx;

    return {
      copy: async () => {
        const ctx = contextOf();
        const text = ctx?.selectionText ?? '';
        if (!text) {
          close();
          return;
        }
        const done = await writeClipboard(text);
        pushToast(done ? { kind: 'ok', text: '已复制' } : { kind: 'warn', text: '复制失败' });
        close();
      },

      cut: async () => {
        const ctx = contextOf();
        const target = ctx?.target ?? null;
        const text = ctx?.selectionText ?? '';
        if (!target || !text) {
          close();
          return;
        }
        const done = await writeClipboard(text);
        if (!done) {
          pushToast({ kind: 'warn', text: '剪切失败：无法写入剪贴板' });
          close();
          return;
        }
        insertText(target, '');
        pushToast({ kind: 'ok', text: '已剪切' });
        close();
      },

      paste: async () => {
        const ctx = contextOf();
        const target = ctx?.target ?? null;
        if (!target) {
          close();
          return;
        }
        try {
          const text = await withTimeout(navigator.clipboard.readText(), CLIPBOARD_TIMEOUT_MS);
          if (!insertText(target, text)) throw new Error('insert-failed');
        } catch {
          pushToast({ kind: 'warn', text: 'WebView 不允许读剪贴板，请按 Ctrl+V 粘贴' });
        }
        close();
      },

      selectAll: () => {
        const ctx = contextOf();
        const target = ctx?.target ?? null;
        if (target) selectAllOf(target);
        close();
      },
    };
  }, [pushToast]);
}
