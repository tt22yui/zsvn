import { describe, expect, it } from 'vitest';
import { countChanges, parseUnified, toSideBySide, wordDiff } from './diff';

describe('parseUnified', () => {
  it('parses hunk, context, add and del with line numbers', () => {
    const rows = parseUnified(
      ['Index: a.ts', '@@ -1,2 +1,3 @@', ' const a = 1;', '-const b = 2;', '+const b = 3;', '+const c = 4;', ' return b;'].join('\n'),
    );
    expect(rows[0]?.kind).toBe('meta');
    expect(rows[1]?.kind).toBe('hunk');
    expect(rows[2]).toMatchObject({ kind: 'ctx', oldNo: 1, newNo: 1 });
    expect(rows[3]).toMatchObject({ kind: 'del', oldNo: 2 });
    expect(rows[4]).toMatchObject({ kind: 'add', newNo: 2 });
    expect(rows[5]).toMatchObject({ kind: 'add', newNo: 3 });
  });

  it('returns empty rows for empty diff', () => {
    expect(parseUnified('')).toEqual([]);
  });
});

/** 把区间还原成文字，断言起来比数字直观。 */
function slices(text: string, marks: Array<[number, number]>): string[] {
  return marks.map(([from, to]) => text.slice(from, to));
}

describe('wordDiff', () => {
  it('marks only the token that changed', () => {
    const oldText = 'const b = 2;';
    const newText = 'const b = 3;';
    const result = wordDiff(oldText, newText);
    expect(slices(oldText, result.old)).toEqual(['2']);
    expect(slices(newText, result.new)).toEqual(['3']);
  });

  it('marks the swapped arguments, not the whole line', () => {
    const oldText = 'foo(a, b);';
    const newText = 'foo(b, a);';
    const result = wordDiff(oldText, newText);
    expect(slices(oldText, result.old)).toEqual(['a', 'b']);
    expect(slices(newText, result.new)).toEqual(['b', 'a']);
  });

  it('ignores whitespace-only changes (re-indent)', () => {
    const result = wordDiff('  doThing();', '    doThing();');
    expect(result.old).toEqual([]);
    expect(result.new).toEqual([]);
  });

  it('falls back to the whole line when the row is huge', () => {
    const oldText = Array.from({ length: 500 }, (_, i) => `a${i}`).join(' ');
    const newText = Array.from({ length: 500 }, (_, i) => `b${i}`).join(' ');
    const result = wordDiff(oldText, newText);
    expect(result.old).toEqual([[0, oldText.length]]);
    expect(result.new).toEqual([[0, newText.length]]);
  });
});

describe('toSideBySide', () => {
  it('pairs a delete with an add and pads the shorter side', () => {
    const rows = parseUnified(
      ['@@ -1,2 +1,3 @@', ' keep();', '-old1();', '-old2();', '+new1();'].join('\n'),
    );
    const sbs = toSideBySide(rows);
    const pairs = sbs.filter((row) => row.type === 'pair');
    expect(pairs).toHaveLength(3);
    // 第一对：两条删除里的第一条对上新增
    expect(pairs[1]).toMatchObject({
      left: { kind: 'del', text: 'old1();', no: 2 },
      right: { kind: 'add', text: 'new1();', no: 2 },
    });
    // 第二对：多出来的删除，右侧补空
    expect(pairs[2]).toMatchObject({
      left: { kind: 'del', text: 'old2();', no: 3 },
      right: { kind: 'empty' },
    });
  });

  it('keeps context on both sides with their own line numbers', () => {
    const rows = parseUnified(['@@ -10,1 +20,1 @@', ' same();'].join('\n'));
    const pair = toSideBySide(rows).find((row) => row.type === 'pair');
    expect(pair?.left).toMatchObject({ kind: 'ctx', no: 10 });
    expect(pair?.right).toMatchObject({ kind: 'ctx', no: 20 });
  });

  it('passes hunk headers through as full-width rows', () => {
    const rows = parseUnified('@@ -1,1 +1,1 @@');
    const sbs = toSideBySide(rows);
    expect(sbs[0]).toMatchObject({ type: 'hunk', text: '@@ -1,1 +1,1 @@' });
  });
});

describe('countChanges', () => {
  it('counts added and removed rows', () => {
    const rows = parseUnified(['@@ -1 +1,2 @@', '-a', '+b', '+c'].join('\n'));
    expect(countChanges(rows)).toEqual({ added: 2, removed: 1 });
  });
});
