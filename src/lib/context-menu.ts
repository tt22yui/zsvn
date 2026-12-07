/**
 * 右键菜单的全部判定逻辑：纯函数，无副作用，不读 store。
 *
 * 放在 `lib/` 的原因：可用性矩阵是唯一真相，必须能被 vitest 直接 import。
 * 这里对 `window` / `document` 都做了存在性判断，所以在 node 环境里也能跑。
 */

export type MenuItemId = 'cut' | 'copy' | 'paste' | 'selectAll';

/** 右键落点的上下文快照。 */
export interface MenuContext {
  target: HTMLElement | null;
  /** input（非 button/hidden 类）/ textarea / [contenteditable="true"] */
  editable: boolean;
  /** 祖先链上 computed.userSelect === 'text'（含 `.allow-select`） */
  selectable: boolean;
  /** DOM 选区文本；input / textarea 用 selectionStart/End 取值 */
  selectionText: string;
}

/** 四个动作的真实实现由 `useClipboardActions` 提供。 */
export interface MenuActions {
  cut(): Promise<void>;
  copy(): Promise<void>;
  paste(): Promise<void>;
  selectAll(): void;
}

export interface MenuItem {
  id: MenuItemId;
  /** 剪切 / 复制 / 粘贴 / 全选 */
  label: string;
  /** Ctrl+X 等（仅展示，不吃键盘） */
  shortcut: string;
  enabled: boolean;
  run(): void | Promise<void>;
}

/** 尺寸，供视口内 clamp 使用。 */
export interface Size {
  width: number;
  height: number;
}

/** 非文本类 input：右键菜单对它们没有意义。 */
const NON_TEXT_INPUTS = new Set([
  'button',
  'submit',
  'reset',
  'checkbox',
  'radio',
  'file',
  'hidden',
  'image',
  'range',
  'color',
  'search',
]);

function hasDom(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function tagOf(node: HTMLElement): string {
  const tag = node.tagName;
  return typeof tag === 'string' ? tag.toUpperCase() : '';
}

function attrOf(node: HTMLElement, name: string): string | null {
  return typeof node.getAttribute === 'function' ? node.getAttribute(name) : null;
}

function isDisabled(node: HTMLElement): boolean {
  return (node as unknown as { disabled?: boolean }).disabled === true;
}

function isField(node: HTMLElement): boolean {
  const tag = tagOf(node);
  return tag === 'INPUT' || tag === 'TEXTAREA';
}

/** 能否往里面写字符。 */
export function isEditable(target: HTMLElement | null): boolean {
  if (!target) return false;
  const tag = tagOf(target);
  if (tag === 'TEXTAREA') return !isDisabled(target);
  if (tag === 'INPUT') {
    const type = (attrOf(target, 'type') ?? 'text').toLowerCase();
    if (NON_TEXT_INPUTS.has(type)) return false;
    return !isDisabled(target);
  }
  if (target.isContentEditable === true) return true;
  return attrOf(target, 'contenteditable') === 'true';
}

/** 祖先链上有没有 `user-select: text`（`.allow-select` 就是靠它生效的）。 */
export function isSelectableRegion(target: HTMLElement | null): boolean {
  if (!target) return false;
  let node: HTMLElement | null = target;
  while (node) {
    if (userSelectOf(node) === 'text') return true;
    node = node.parentElement;
  }
  return false;
}

function userSelectOf(node: HTMLElement): string {
  if (!hasDom() || typeof window.getComputedStyle !== 'function') return '';
  const style = window.getComputedStyle(node);
  const raw = style.userSelect || style.getPropertyValue('user-select');
  return typeof raw === 'string' ? raw.trim() : '';
}

/** 当前选区文本。 */
export function selectionTextOf(target: HTMLElement | null): string {
  if (!target) return '';
  if (isField(target)) {
    const field = target as unknown as {
      value?: unknown;
      selectionStart?: unknown;
      selectionEnd?: unknown;
    };
    const value = typeof field.value === 'string' ? field.value : '';
    const start = typeof field.selectionStart === 'number' ? field.selectionStart : 0;
    const end = typeof field.selectionEnd === 'number' ? field.selectionEnd : start;
    if (start < 0 || end <= start) return '';
    return value.slice(start, end);
  }
  if (!hasDom()) return '';
  const selection = window.getSelection();
  return selection ? selection.toString().trim() : '';
}

/** 采集上下文：组件只负责画，判定全在这里。 */
export function describeContext(target: HTMLElement | null): MenuContext {
  return {
    target,
    editable: isEditable(target),
    selectable: isSelectableRegion(target),
    selectionText: selectionTextOf(target),
  };
}

/**
 * 三者皆假时只 `preventDefault`，不弹菜单：
 * 全站禁选之后，空白处确实没有任何可操作项，弹一屏灰按钮更像是坏了。
 */
export function shouldOpenMenu(ctx: MenuContext): boolean {
  return ctx.editable || ctx.selectable || ctx.selectionText.length > 0;
}

/**
 * 可用性矩阵的唯一真相。
 *
 * | 剪切 | `editable && selectionText !== ''` |
 * | 复制 | `selectionText !== ''` |
 * | 粘贴 | `editable`（始终可点，失败降级提示） |
 * | 全选 | `editable || selectable` |
 */
export function buildMenu(ctx: MenuContext, actions: MenuActions): MenuItem[] {
  const hasSelection = ctx.selectionText.length > 0;
  return [
    {
      id: 'cut',
      label: '剪切',
      shortcut: 'Ctrl+X',
      enabled: ctx.editable && hasSelection,
      run: () => actions.cut(),
    },
    {
      id: 'copy',
      label: '复制',
      shortcut: 'Ctrl+C',
      enabled: hasSelection,
      run: () => actions.copy(),
    },
    {
      id: 'paste',
      label: '粘贴',
      shortcut: 'Ctrl+V',
      enabled: ctx.editable,
      run: () => actions.paste(),
    },
    {
      id: 'selectAll',
      label: '全选',
      shortcut: 'Ctrl+A',
      enabled: ctx.editable || ctx.selectable,
      run: () => actions.selectAll(),
    },
  ];
}

/** 给剪贴板操作加超时：WebView2 读剪贴板可能既不成功也不失败，就是挂着。 */
export function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

/** 把菜单摆到视口内（右下贴边时向内收，左上越界时向内推）。 */
export function clampToViewport(x: number, y: number, size: Size, viewport: Size): { x: number; y: number } {
  const margin = 4;
  const maxX = Math.max(margin, viewport.width - size.width - margin);
  const maxY = Math.max(margin, viewport.height - size.height - margin);
  return {
    x: Math.round(Math.min(Math.max(x, margin), maxX)),
    y: Math.round(Math.min(Math.max(y, margin), maxY)),
  };
}

/**
 * 往受控输入里写文本。
 *
 * React 会在元素实例上挂一个 value tracker，直接 `el.value = ...` 会让 tracker 认为
 * 「值没变」，onChange 就不触发。这里走**原型上的原生 setter** 再补一个 input 事件，
 * 和人工输入的路径一致。
 */
export function insertText(target: HTMLElement, text: string): boolean {
  if (!isEditable(target)) return false;

  if (isField(target)) {
    const field = target as unknown as HTMLInputElement | HTMLTextAreaElement;
    if (typeof field.value !== 'string') return false;
    const start = typeof field.selectionStart === 'number' ? field.selectionStart : field.value.length;
    const end = typeof field.selectionEnd === 'number' ? field.selectionEnd : start;
    const next = `${field.value.slice(0, start)}${text}${field.value.slice(end)}`;
    assignValue(field, next);
    if (typeof field.setSelectionRange === 'function') {
      const caret = start + text.length;
      field.setSelectionRange(caret, caret);
    }
    dispatchInput(target, text);
    return true;
  }

  if (!hasDom()) return false;
  target.focus();
  if (typeof document.execCommand === 'function') {
    return document.execCommand('insertText', false, text);
  }
  return false;
}

function assignValue(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = Object.getPrototypeOf(field) as object | null;
  const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : undefined;
  const setter = descriptor?.set;
  if (typeof setter === 'function') {
    setter.call(field, value);
    return;
  }
  field.value = value;
}

function dispatchInput(target: HTMLElement, text: string): void {
  if (typeof InputEvent === 'function') {
    target.dispatchEvent(
      new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }),
    );
    return;
  }
  target.dispatchEvent(new Event('input', { bubbles: true }));
}
