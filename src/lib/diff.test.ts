import { describe, expect, it } from 'vitest';
import { parseUnified } from './diff';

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
