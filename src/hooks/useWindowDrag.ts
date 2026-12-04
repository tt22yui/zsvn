import { useEffect } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';

const IGNORE_SELECTOR = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  'dialog',
  '[contenteditable="true"]',
  '[draggable="true"]',
  '[data-no-drag]',
  '.file-row',
  '.side-row',
  '.hrow',
  '.frow',
  '.up-item',
  '.cf-row',
  '.tab',
].join(',');

function isTextSelectable(target: HTMLElement): boolean {
  let node: HTMLElement | null = target;
  while (node) {
    if (getComputedStyle(node).userSelect === 'text') return true;
    node = node.parentElement;
  }
  return false;
}

/**
 * 任意空白处拖窗口。
 *
 * - 监听挂在 window：圆角外那几像素落在 body 上，挂在 .app 里会漏掉。
 * - 4px 阈值才 startDragging：否则下一次 click 会被系统拖动循环吃掉。
 * - 按钮 / 输入 / 列表整行 / 可选文字区域都排除。
 */
export function useWindowDrag(): void {
  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) return;

    let startX = 0;
    let startY = 0;
    let armed = false;
    let moveHandler: ((event: MouseEvent) => void) | null = null;
    let upHandler: (() => void) | null = null;
    let blurHandler: (() => void) | null = null;

    const cleanup = (): void => {
      armed = false;
      if (moveHandler) window.removeEventListener('mousemove', moveHandler);
      if (upHandler) window.removeEventListener('mouseup', upHandler);
      if (blurHandler) window.removeEventListener('blur', blurHandler);
      moveHandler = null;
      upHandler = null;
      blurHandler = null;
    };

    const onDown = (event: MouseEvent): void => {
      if (event.button !== 0 || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest(IGNORE_SELECTOR)) return;
      if (isTextSelectable(target)) return;

      startX = event.clientX;
      startY = event.clientY;
      armed = true;

      moveHandler = (moveEvent: MouseEvent): void => {
        if (!armed) return;
        if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 4) return;
        cleanup();
        void getCurrentWindow().startDragging().catch(() => undefined);
      };
      upHandler = () => cleanup();
      blurHandler = () => cleanup();

      window.addEventListener('mousemove', moveHandler);
      window.addEventListener('mouseup', upHandler);
      window.addEventListener('blur', blurHandler);
    };

    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('mousedown', onDown);
      cleanup();
    };
  }, []);
}
