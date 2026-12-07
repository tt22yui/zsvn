import { useEffect } from 'react';
import { clampToViewport, describeContext, shouldOpenMenu } from '@/lib/context-menu';
import { useContextMenuStore } from '@/lib/context-menu-store';

/** 首帧定位用的估算尺寸；真正的尺寸在 `ContextMenu` 里量完再校一次。 */
const MENU_SIZE = { width: 184, height: 152 };

/**
 * 全站右键守卫。
 *
 * `contextmenu` 在 **window 捕获阶段** 无条件 `preventDefault()`：这是「去原生菜单」的硬保证，
 * 窗口任何位置（标题栏 / 空白 / 列表 / 状态栏 / 按钮 / 圆角外 / 弹窗内）都不会出系统菜单。
 * 之后再判断要不要弹自己的菜单。
 */
export function useContextMenuGuard(): void {
  useEffect(() => {
    const onContextMenu = (event: MouseEvent): void => {
      event.preventDefault();

      const store = useContextMenuStore.getState();
      const target = event.target instanceof Element ? (event.target as HTMLElement) : null;
      if (!target) {
        store.close();
        return;
      }

      const ctx = describeContext(target);
      // `data-ctx-menu` 是扩展口：任意元素加上它就能强制弹菜单（即使三项判定都为假）。
      const forced = target.closest('[data-ctx-menu]') !== null;
      if (!shouldOpenMenu(ctx) && !forced) {
        store.close();
        return;
      }

      const point = clampToViewport(event.clientX, event.clientY, MENU_SIZE, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      store.openAt(point.x, point.y, ctx);
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      const store = useContextMenuStore.getState();
      if (!store.open) return;
      // 菜单开着时 ESC 只关菜单，不让底下的弹窗跟着关。
      event.preventDefault();
      event.stopPropagation();
      store.close();
    };

    const onMouseDown = (event: MouseEvent): void => {
      const store = useContextMenuStore.getState();
      if (!store.open) return;
      // 点在菜单上：交给菜单项自己的 onClick；其余位置一律先关（不 preventDefault，点击照常生效）。
      if (event.target instanceof Element && event.target.closest('.ctx-menu')) return;
      store.close();
    };

    const onDismiss = (): void => {
      const store = useContextMenuStore.getState();
      if (store.open) store.close();
    };

    window.addEventListener('contextmenu', onContextMenu, { capture: true });
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('mousedown', onMouseDown, { capture: true });
    window.addEventListener('scroll', onDismiss, { capture: true, passive: true });
    window.addEventListener('resize', onDismiss);
    window.addEventListener('blur', onDismiss);

    return () => {
      window.removeEventListener('contextmenu', onContextMenu, { capture: true });
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('mousedown', onMouseDown, { capture: true });
      window.removeEventListener('scroll', onDismiss, { capture: true });
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('blur', onDismiss);
    };
  }, []);
}
