import { describe, expect, it } from 'vitest';
import { branchLabel, statusTone, toWcPath } from './format';
import type { WcInfo } from './types';

const wc: WcInfo = {
  path: 'D:/work/myproject',
  wcRoot: 'D:/work/myproject',
  url: 'https://svn.example.com/repos/myproject/trunk',
  branchDir: 'trunk',
  relativeUrl: '^/trunk',
  repoRoot: 'https://svn.example.com/repos/myproject',
  revision: 1284,
  lastChangedRev: 1284,
  lastChangedAuthor: 'demo',
  lastChangedAt: '2026-12-04T05:00:00Z',
  mixed: false,
  hasLocalMods: false,
  versionRaw: '1284',
  svnVersion: '1.14.5',
  externals: [],
};

describe('format helpers', () => {
  it('maps repo paths to working copy paths', () => {
    expect(toWcPath('/trunk/src/a.ts', 'trunk')).toBe('src/a.ts');
    expect(toWcPath('/branches/v1/src/a.ts', 'branches/v1')).toBe('src/a.ts');
    expect(toWcPath('/tags/v1/a.ts', 'trunk')).toBe('tags/v1/a.ts');
  });

  it('uses the branch directory as the label', () => {
    expect(branchLabel(wc)).toBe('trunk');
    expect(branchLabel({ ...wc, branchDir: 'branches/release-1.9' })).toBe('release-1.9');
    expect(branchLabel({ ...wc, branchDir: null, wcRoot: 'D:/work/demo' })).toBe('demo');
  });

  it('maps status letters to tone classes', () => {
    expect(statusTone('M')).toBe('st-m');
    expect(statusTone('C')).toBe('st-c');
    expect(statusTone('!')).toBe('st-d');
    expect(statusTone('?')).toBe('st-q');
  });
});
