/**
 * 自绘 tooltip 层（P1）。
 *
 * 界面里有三十来处提示还是原生 `title`：延迟约 1 秒、样式由系统给（深色窗口上弹出
 * 一块白底黑字的方框），在无边框窗口里非常跳。这份组件不要求改调用点 ——
 * 它在 `document` 上做一次事件委托：鼠标进入带 `[title]` 的元素时先把 title 摘掉
 * （原生提示要 500ms 才出现，抢在它前面就能彻底压住），260ms 后画自己的浮层；
 * 离开或点击时把 title 还回去，所以屏幕阅读器与非悬停状态的行为完全不变。
 *
 * 为什么用 `fixed` + 视口坐标：浮层要贴着元素，而元素可能在任何滚动容器里。
 * `.app` 没有 transform / filter，里面 fixed 不会被裁剪，四边另有 clamp 兜底。
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

type Tip = { text: string; x: number; y: number; below: boolean };

/** 悬停多久弹出来。比系统的 500ms 短，又不会在扫过列表时一路弹。 */
const SHOW_DELAY = 260;
/** 浮层与窗口边缘的最小距离。 */
const EDGE = 8;

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    let host: HTMLElement | null = null;
    let saved = '';

    const restore = (): void => {
      if (host !== null && saved !== '') {
        host.setAttribute('title', saved);
      }
      host = null;
      saved = '';
    };

    const hide = (): void => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      setTip(null);
      restore();
    };

    const show = (target: HTMLElement): void => {
      const text = target.getAttribute('title')?.trim() ?? '';
      if (text === '') {
        return;
      }
      host = target;
      saved = text;
      target.setAttribute('title', '');
      timer = window.setTimeout(() => {
        // 延迟期间元素可能已经消失（列表滚动 / 重新渲染）。
        if (host !== target || !target.isConnected) {
          return;
        }
        const rect = target.getBoundingClientRect();
        const below = rect.bottom + 34 < window.innerHeight;
        setTip({
          text,
          x: rect.left + rect.width / 2,
          y: below ? rect.bottom + 6 : rect.top - 6,
          below,
        });
      }, SHOW_DELAY);
    };

    const onOver = (event: MouseEvent): void => {
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>('[title]') ?? null;
      // 同一颗元素内部从一个子节点移到另一个：不算「换了对象」，别重开计时器。
      if (el === host) {
        return;
      }
      hide();
      if (el === null) {
        return;
      }
      // 右键菜单自带键盘/悬停反馈，再叠一层浮层会挡住下一项。
      if (el.closest('.ctx-menu, .tip-layer') !== null) {
        return;
      }
      show(el);
    };

    document.addEventListener('mouseover', onOver);
    // 按下、滚动、窗口失焦都必须收掉：位置和内容都会立刻过期。
    document.addEventListener('mousedown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('mousedown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
      window.removeEventListener('resize', hide);
      hide();
    };
  }, []);

  // 贴边时把浮层推回窗口内。layout effect 在绘制前跑，读数与改值不会闪。
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (tip === null || el === null) {
      return;
    }
    const half = el.offsetWidth / 2;
    const min = EDGE + half;
    const max = Math.max(min, window.innerWidth - EDGE - half);
    el.style.left = `${Math.min(Math.max(tip.x, min), max)}px`;
  }, [tip]);

  if (tip === null) {
    return null;
  }

  return (
    <div
      ref={boxRef}
      className="tip-layer"
      role="tooltip"
      style={{
        left: tip.x,
        top: tip.y,
        transform: tip.below ? 'translateX(-50%)' : 'translateX(-50%) translateY(-100%)',
      }}
    >
      {tip.text}
    </div>
  );
}
