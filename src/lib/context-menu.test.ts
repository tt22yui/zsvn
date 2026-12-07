import { describe, expect, it } from 'vitest';
import {
  buildMenu,
  clampToViewport,
  describeContext,
  insertText,
  isEditable,
  shouldOpenMenu,
  withTimeout,
  type MenuActions,
  type MenuContext,
} from './context-menu';

interface FakeProps {
  attributes?: Record<string, string>;
  value?: string;
  selectionStart?: number;
  selectionEnd?: number;
  disabled?: boolean;
  isContentEditable?: boolean;
  parentElement?: HTMLElement | null;
}

/** node 环境没有 DOM，这里用最小鸭子类型对象喂纯函数。 */
function el(tagName: string, props: FakeProps = {}): HTMLElement {
  const { attributes = {}, parentElement = null, ...rest } = props;
  const base = {
    tagName,
    parentElement,
    isContentEditable: false,
    getAttribute: (name: string): string | null => attributes[name] ?? null,
    ...rest,
  };
  return base as unknown as HTMLElement;
}

function ctxOf(partial: Partial<MenuContext>): MenuContext {
  return {
    target: null,
    editable: false,
    selectable: false,
    selectionText: '',
    ...partial,
  };
}

const noopActions: MenuActions = {
  cut: async () => undefined,
  copy: async () => undefined,
  paste: async () => undefined,
  selectAll: () => undefined,
};

function enabledOf(ctx: MenuContext): Record<string, boolean> {
  return Object.fromEntries(buildMenu(ctx, noopActions).map((item) => [item.id, item.enabled]));
}

describe('isEditable', () => {
  it('recognises text inputs and textareas', () => {
    expect(isEditable(el('INPUT', { attributes: { type: 'text' } }))).toBe(true);
    expect(isEditable(el('INPUT'))).toBe(true);
    expect(isEditable(el('TEXTAREA'))).toBe(true);
  });

  it('rejects button-like, hidden and disabled fields', () => {
    expect(isEditable(el('INPUT', { attributes: { type: 'checkbox' } }))).toBe(false);
    expect(isEditable(el('INPUT', { attributes: { type: 'hidden' } }))).toBe(false);
    expect(isEditable(el('INPUT', { attributes: { type: 'file' } }))).toBe(false);
    expect(isEditable(el('INPUT', { disabled: true }))).toBe(false);
  });

  it('accepts contenteditable and rejects plain containers', () => {
    expect(isEditable(el('DIV', { isContentEditable: true }))).toBe(true);
    expect(isEditable(el('DIV', { attributes: { contenteditable: 'true' } }))).toBe(true);
    expect(isEditable(el('DIV'))).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
});

describe('selectionTextOf', () => {
  it('reads the selected slice of an input', () => {
    const field = el('INPUT', { value: 'hello world', selectionStart: 6, selectionEnd: 11 });
    expect(describeContext(field).selectionText).toBe('world');
  });

  it('returns empty text for a collapsed selection', () => {
    const field = el('TEXTAREA', { value: 'abc', selectionStart: 1, selectionEnd: 1 });
    expect(describeContext(field).selectionText).toBe('');
  });
});

describe('shouldOpenMenu', () => {
  it('stays closed on a dead blank area', () => {
    expect(shouldOpenMenu(ctxOf({}))).toBe(false);
  });

  it('opens for editable, selectable and selected contexts', () => {
    expect(shouldOpenMenu(ctxOf({ editable: true }))).toBe(true);
    expect(shouldOpenMenu(ctxOf({ selectable: true }))).toBe(true);
    expect(shouldOpenMenu(ctxOf({ selectionText: 'abc' }))).toBe(true);
  });
});

describe('buildMenu', () => {
  it('enables all four items for an editable field with a selection', () => {
    const enabled = enabledOf(ctxOf({ editable: true, selectable: true, selectionText: 'abc' }));
    expect(enabled).toEqual({ cut: true, copy: true, paste: true, selectAll: true });
  });

  it('disables cut and paste inside a read-only allow-select region', () => {
    const enabled = enabledOf(ctxOf({ selectable: true, selectionText: 'diff line' }));
    expect(enabled).toEqual({ cut: false, copy: true, paste: false, selectAll: true });
  });

  it('disables cut without a selection but keeps paste and select-all', () => {
    const enabled = enabledOf(ctxOf({ editable: true, selectable: true }));
    expect(enabled).toEqual({ cut: false, copy: false, paste: true, selectAll: true });
  });

  it('keeps the labels and shortcuts stable', () => {
    const items = buildMenu(ctxOf({ editable: true }), noopActions);
    expect(items.map((item) => `${item.label} ${item.shortcut}`)).toEqual([
      '剪切 Ctrl+X',
      '复制 Ctrl+C',
      '粘贴 Ctrl+V',
      '全选 Ctrl+A',
    ]);
  });
});

describe('clampToViewport', () => {
  it('pulls the menu back inside the viewport edges', () => {
    const viewport = { width: 800, height: 600 };
    const size = { width: 180, height: 150 };
    expect(clampToViewport(790, 590, size, viewport)).toEqual({ x: 616, y: 446 });
    expect(clampToViewport(-20, -20, size, viewport)).toEqual({ x: 4, y: 4 });
    expect(clampToViewport(100, 120, size, viewport)).toEqual({ x: 100, y: 120 });
  });
});

describe('withTimeout', () => {
  it('passes through a fast task', async () => {
    await expect(withTimeout(Promise.resolve(7), 50)).resolves.toBe(7);
  });

  it('rejects when the task hangs', async () => {
    await expect(withTimeout(new Promise<number>(() => undefined), 10)).rejects.toThrow('timeout');
  });
});

describe('insertText', () => {
  it('refuses to write into a read-only region', () => {
    expect(insertText(el('DIV'), 'x')).toBe(false);
    expect(insertText(el('INPUT', { attributes: { type: 'checkbox' } }), 'x')).toBe(false);
  });
});
