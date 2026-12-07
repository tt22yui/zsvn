import { useLayoutEffect, useRef, useState } from 'react';
import { buildMenu, clampToViewport, type MenuItem, type Size } from '@/lib/context-menu';
import { useContextMenuStore } from '@/lib/context-menu-store';
import { useClipboardActions } from '@/hooks/useClipboardActions';

/** 量尺寸之前用估算值先摆一次，避免首帧闪到左上角。 */
const FALLBACK_SIZE: Size = { width: 184, height: 152 };

/**
 * 全局唯一的右键菜单。
 *
 * 零 props：开关、坐标、上下文都从 store 读。
 * 根节点带 `data-no-drag`，所以在菜单上按住拖动不会拖窗口。
 * `enabled` 在渲染时现算（菜单开着时用户用键盘改选区也能跟上），不在 `openAt` 时快照。
 */
export function ContextMenu() {
  const open = useContextMenuStore((state) => state.open);
  const x = useContextMenuStore((state) => state.x);
  const y = useContextMenuStore((state) => state.y);
  const ctx = useContextMenuStore((state) => state.ctx);
  const actions = useClipboardActions();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const box = boxRef.current?.getBoundingClientRect();
    const size: Size = box ? { width: box.width, height: box.height } : FALLBACK_SIZE;
    setPos(
      clampToViewport(x, y, size, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    );
  }, [open, x, y]);

  if (!open || !ctx) return null;

  const items = buildMenu(ctx, actions);

  const run = (item: MenuItem): void => {
    if (!item.enabled) return;
    // 动作自己负责关菜单与 toast；这里只兜住异常，不让一次点击炸掉整棵组件树。
    try {
      void Promise.resolve(item.run()).catch(() => undefined);
    } catch {
      useContextMenuStore.getState().close();
    }
  };

  return (
    <div
      ref={boxRef}
      className="ctx-menu"
      data-no-drag
      role="menu"
      aria-label="页面操作"
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          className="ctx-item"
          disabled={!item.enabled}
          onClick={() => run(item)}
        >
          <span className="ctx-label">{item.label}</span>
          <span className="ctx-key">{item.shortcut}</span>
        </button>
      ))}
    </div>
  );
}
