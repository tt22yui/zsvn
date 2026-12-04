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

/**
 * 跟踪最大化 / 贴边状态与 DPI。
 *
 * 外壳圆角归零的判据不只看 isMaximized()：Win11 左右半屏 / 上下半屏
 * 也不是 isMaximized()，但贴边窗口必须是直角。这里用「外框尺寸接近工作区」
 * 判贴边：任一维达到工作区 98% 就按直角处理。
 */
export function useWindowFrame(): WindowFrame {
  const [frame, setFrame] = useState<WindowFrame>(INITIAL);

  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) return;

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

    return () => {
      disposed = true;
      unlisteners.forEach((un) => un());
    };
  }, []);

  return frame;
}
