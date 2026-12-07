import { useEffect, useState } from 'react';
import type { UnlistenFn } from '@tauri-apps/api/event';
import { currentMonitor, getCurrentWindow } from '@tauri-apps/api/window';

export interface WindowFrame {
  maximized: boolean;
  scaleFactor: number;
  /** 逻辑像素：innerSize / scaleFactor */
  innerWidth: number;
  innerHeight: number;
}

const INITIAL: WindowFrame = {
  maximized: false,
  scaleFactor: 1,
  innerWidth: 0,
  innerHeight: 0,
};

/** 贴边判定容差（逻辑像素）：某些 DPI 下 workArea 与窗口尺寸会差 1px。 */
const EDGE_TOLERANCE = 2;

/**
 * 跟踪最大化 / 贴边状态与 DPI。
 *
 * 外壳圆角归零的判据不只看 isMaximized()：Win11 左右半屏 / 上下半屏
 * 也不是 isMaximized()，但贴边窗口必须是直角。这里用「外框尺寸接近工作区」
 * 判贴边：任一维达到工作区 98% 就按直角处理。
 *
 * 没有 `__TAURI_INTERNALS__` 时（纯 `vite dev` 浏览器）退回 DOM 口径：
 * 视口尺寸对齐 `screen.avail*` 就当作最大化，保证 `data-max` 仍然能正确置位。
 */
export function useWindowFrame(): WindowFrame {
  const [frame, setFrame] = useState<WindowFrame>(INITIAL);

  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) {
      const syncDom = (): void => {
        const width = Math.round(window.innerWidth);
        const height = Math.round(window.innerHeight);
        const availWidth = typeof window.screen === 'undefined' ? width : window.screen.availWidth;
        const availHeight =
          typeof window.screen === 'undefined' ? height : window.screen.availHeight;
        const square =
          Math.abs(width - availWidth) <= EDGE_TOLERANCE ||
          Math.abs(height - availHeight) <= EDGE_TOLERANCE;
        document.documentElement.dataset.max = square ? '1' : '0';
        setFrame({
          maximized: square,
          scaleFactor: window.devicePixelRatio || 1,
          innerWidth: width,
          innerHeight: height,
        });
      };
      syncDom();
      window.addEventListener('resize', syncDom);
      return () => window.removeEventListener('resize', syncDom);
    }

    const win = getCurrentWindow();
    let disposed = false;
    const unlisteners: UnlistenFn[] = [];

    const sync = async (): Promise<void> => {
      try {
        const [maximized, inner, scale, monitor] = await Promise.all([
          win.isMaximized(),
          win.innerSize(),
          win.scaleFactor(),
          currentMonitor(),
        ]);

        let square = maximized;
        if (monitor) {
          const outer = await win.outerSize();
          const work = monitor.workArea.size;
          if (outer.width >= work.width * 0.98 || outer.height >= work.height * 0.98) {
            square = true;
          }
        }

        if (disposed) return;
        document.documentElement.dataset.max = square ? '1' : '0';
        setFrame({
          maximized: square,
          scaleFactor: scale,
          innerWidth: Math.round(inner.width / scale),
          innerHeight: Math.round(inner.height / scale),
        });
      } catch {
        /* 窗口正在销毁时查询会失败，忽略 */
      }
    };

    void sync();
    void win.onResized(() => void sync()).then((un) => unlisteners.push(un));
    void win.onMoved(() => void sync()).then((un) => unlisteners.push(un));
    void win.onScaleChanged(() => void sync()).then((un) => unlisteners.push(un));
    // 常驻 resize 兜底：个别情况下 WebView 的尺寸变化比窗口事件晚一帧。
    const onResize = (): void => void sync();
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      unlisteners.forEach((un) => un());
    };
  }, []);

  return frame;
}
