/**
 * 自绘悬停提示层（P2）。
 *
 * 界面里有三十来处提示还是原生 `title`：延迟约 1 秒、样式由系统给（深色窗口上弹出
 * 一块白底黑字的方框），在无边框窗口里非常跳。这份组件不要求改调用点 ——
 * 它在 `document` 上做一次事件委托：鼠标进入带 `[title]` 的元素时先把 title 摘掉
 * （原生提示要 500ms 才出现，抢在它前面就能彻底压住），延迟后画自己的浮层；
 * 离开或点击时把 title 还回去，所以屏幕阅读器与非悬停状态的行为完全不变。
 *
 * 定位交给 @floating-ui/dom（2.4kB，无 React 依赖）：offset / flip / shift / arrow
 * 四个中间件负责贴边翻转与箭头对齐。上一版是手算 clamp —— 只会横向内收，不会翻转，
 * 也没有箭头，所以「浮层到底指的是哪颗按钮」全靠距离猜。
 *
 * 两种形态，同一个来源属性：
 *   - 默认（B）：标题 + 说明 + 快捷键芯片，箭头指向元素。
 *   - `data-tip-card`（C）：多一层标题字重与底部分隔行，给少数「需要讲清楚」的提示。
 * 可选属性：data-tip-sub（说明）、data-tip-key（快捷键）、data-tip-code（命令，卡片用）。
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { arrow, computePosition, flip, offset, shift } from '@floating-ui/dom';

type Tip = {
  host: HTMLElement;
  main: string;
  sub: string;
  key: string;
  code: string;
  card: boolean;
};

type Pos = {
  x: number;
  y: number;
  side: string;
  ax: number | null;
  ay: number | null;
};

/** 悬停多久弹出来。比系统的 500ms 短，又不会在扫过列表时一路弹。 */
const SHOW_DELAY = 260;
/** 离开上一条之后多久内移到下一条可以立刻出现（Floating UI 的 delay group 语义）。 */
const GROUP_MS = 480;
/** 浮层与窗口边缘的最小距离。 */
const EDGE = 8;
const TIP_ID = 'zsvn-tip';

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const arrowRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let timer = 0;
    let host: HTMLElement | null = null;
    let saved = '';
    let savedDesc: string | null = null;
    let lastHideAt = 0;

    /** 摘掉 title 并挂上描述关联；离开时原样还回去。 */
    const attach = (el: HTMLElement): void => {
      host = el;
      saved = el.getAttribute('title') ?? '';
      savedDesc = el.getAttribute('aria-describedby');
      el.setAttribute('title', '');
      el.setAttribute('aria-describedby', TIP_ID);
    };

    const detach = (): void => {
      if (host === null) {
        return;
      }
      if (saved !== '') {
        host.setAttribute('title', saved);
      }
      if (savedDesc === null) {
        host.removeAttribute('aria-describedby');
      } else {
        host.setAttribute('aria-describedby', savedDesc);
      }
      host = null;
      saved = '';
      savedDesc = null;
    };

    const hide = (): void => {
      if (timer !== 0) {
        window.clearTimeout(timer);
        timer = 0;
      }
      if (host !== null) {
        lastHideAt = Date.now();
      }
      setTip(null);
      setPos(null);
      detach();
    };

    const reveal = (el: HTMLElement, main: string): void => {
      setPos(null);
      setTip({
        host: el,
        main,
        sub: el.dataset.tipSub?.trim() ?? '',
        key: el.dataset.tipKey?.trim() ?? '',
        code: el.dataset.tipCode?.trim() ?? '',
        card: el.hasAttribute('data-tip-card'),
      });
    };

    const pick = (node: EventTarget | null): HTMLElement | null => {
      const el = (node as HTMLElement | null)?.closest<HTMLElement>('[title]') ?? null;
      // 右键菜单自带键盘/悬停反馈，再叠一层浮层会挡住下一项。
      if (el === null || el.closest('.ctx-menu, .tip-layer') !== null) {
        return null;
      }
      return el;
    };

    const onOver = (event: MouseEvent): void => {
      const el = pick(event.target);
      // 同一颗元素内部从一个子节点移到另一个：不算「换了对象」，别重开计时器。
      if (el === host) {
        return;
      }
      hide();
      if (el === null) {
        return;
      }
      const main = el.getAttribute('title')?.trim() ?? '';
      if (main === '') {
        return;
      }
      attach(el);
      const recent = Date.now() - lastHideAt < GROUP_MS;
      timer = window.setTimeout(() => {
        timer = 0;
        // 延迟期间元素可能已经消失（列表滚动 / 重新渲染）。
        if (host === el && el.isConnected) {
          reveal(el, main);
        }
      }, recent ? 0 : SHOW_DELAY);
    };

    // 键盘 Tab 过来也要给提示；鼠标点出来的焦点（:focus-visible 不成立）不弹。
    const onFocus = (event: FocusEvent): void => {
      const el = pick(event.target);
      if (el === null || !el.matches(':focus-visible')) {
        return;
      }
      const main = el.getAttribute('title')?.trim() ?? '';
      if (main === '') {
        return;
      }
      hide();
      attach(el);
      reveal(el, main);
    };

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        hide();
      }
    };

    document.addEventListener('mouseover', onOver);
    document.addEventListener('focusin', onFocus);
    // 按下、滚动、窗口失焦都必须收掉：位置和内容都会立刻过期。
    document.addEventListener('mousedown', hide, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('mousedown', hide, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
      window.removeEventListener('resize', hide);
      hide();
    };
  }, []);

  // 先渲染（visibility: hidden）再量尺寸定位：箭头与翻转都依赖真实宽高。
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (tip === null || box === null) {
      return;
    }
    const arrowEl = arrowRef.current;
    const middleware = [
      offset(tip.card ? 9 : 7),
      flip({ padding: EDGE }),
      shift({ padding: EDGE }),
    ];
    if (arrowEl !== null) {
      middleware.push(arrow({ element: arrowEl, padding: 10 }));
    }

    let alive = true;
    void computePosition(tip.host, box, { strategy: 'fixed', placement: 'bottom', middleware }).then(
      (result) => {
        if (!alive) {
          return;
        }
        setPos({
          x: result.x,
          y: result.y,
          side: result.placement.split('-')[0] ?? 'bottom',
          ax: result.middlewareData.arrow?.x ?? null,
          ay: result.middlewareData.arrow?.y ?? null,
        });
      },
    );
    return () => {
      alive = false;
    };
  }, [tip]);

  if (tip === null) {
    return null;
  }

  return (
    <div
      ref={boxRef}
      id={TIP_ID}
      className="tip-layer"
      role="tooltip"
      data-kind={tip.card ? 'card' : 'plain'}
      data-side={pos?.side ?? 'bottom'}
      data-ready={pos === null ? 'false' : 'true'}
      style={{
        left: pos?.x ?? 0,
        top: pos?.y ?? 0,
        visibility: pos === null ? 'hidden' : undefined,
      }}
    >
      <div className="tip-head">
        <span className="tip-main">{tip.main}</span>
        {tip.key !== '' ? <kbd className="tip-kbd">{tip.key}</kbd> : null}
      </div>
      {tip.sub !== '' ? <p className="tip-sub">{tip.sub}</p> : null}
      {tip.card && tip.code !== '' ? (
        <div className="tip-foot">
          <code>{tip.code}</code>
        </div>
      ) : null}
      <span
        ref={arrowRef}
        className="tip-arrow"
        style={{ left: pos?.ax ?? undefined, top: pos?.ay ?? undefined }}
      />
    </div>
  );
}
