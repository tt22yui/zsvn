export interface DiffRow {
  kind: 'meta' | 'hunk' | 'add' | 'del' | 'ctx';
  text: string;
  oldNo?: number;
  newNo?: number;
}/** 把 unified diff 拆成可渲染的行；行号从 hunk 头推算。 */
export function parseUnified(unified: string, limit = 6000): DiffRow[] {
  if (!unified.trim()) return [];

  const rows: DiffRow[] = [];
  let oldNo = 0;
  let newNo = 0;

  for (const line of unified.split('\n')) {
    if (rows.length >= limit) {
      rows.push({ kind: 'meta', text: `… 还有更多内容未展示（超过 ${limit} 行）` });
      break;
    }
    if (line.startsWith('@@')) {
      const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (match) {
        oldNo = Number(match[1]);
        newNo = Number(match[2]);
      }
      rows.push({ kind: 'hunk', text: line });
      continue;
    }
    if (
      line.startsWith('Index:') ||
      line.startsWith('===') ||
      line.startsWith('---') ||
      line.startsWith('+++') ||
      line.startsWith('\\')
    ) {
      rows.push({ kind: 'meta', text: line });
      continue;
    }
    if (line.startsWith('+')) {
      rows.push({ kind: 'add', text: line.slice(1), newNo });
      newNo += 1;
      continue;
    }
    if (line.startsWith('-')) {
      rows.push({ kind: 'del', text: line.slice(1), oldNo });
      oldNo += 1;
      continue;
    }
    if (line.startsWith(' ')) {
      rows.push({ kind: 'ctx', text: line.slice(1), oldNo, newNo });
      oldNo += 1;
      newNo += 1;
      continue;
    }
    if (line === '') {
      rows.push({ kind: 'meta', text: '' });
      continue;
    }
    rows.push({ kind: 'meta', text: line });
  }

  return rows;
}

/* ============================ 并排视图 + 词级差异 ============================ */

/** 字符区间 `[start, end)`，用于把一段文字切成「变了 / 没变」两种片段。 */
export type Marks = Array<[number, number]>;

export type CellKind = 'ctx' | 'del' | 'add' | 'empty';

export interface SbsCell {
  kind: CellKind;
  text: string;
  /** 该侧行号；空单元格没有。 */
  no: number | null;
  /** 词级差异区间；整行新增/删除时为空（整行底色已经说明问题）。 */
  marks?: Marks;
}

export interface SbsRow {
  /** `hunk` / `meta` 跨两列显示，`pair` 是一左一右两格。 */
  type: 'pair' | 'hunk' | 'meta';
  text?: string;
  left: SbsCell;
  right: SbsCell;
}

const EMPTY_CELL: SbsCell = { kind: 'empty', text: '', no: null };

function delCell(row: DiffRow, marks?: Marks): SbsCell {
  return { kind: 'del', text: row.text, no: row.oldNo ?? null, marks };
}

function addCell(row: DiffRow, marks?: Marks): SbsCell {
  return { kind: 'add', text: row.text, no: row.newNo ?? null, marks };
}

interface Token {
  start: number;
  end: number;
}

/** 按「词 / 空白 / 单个符号」切分，保留每个 token 在原文里的偏移。 */
function tokenize(text: string): Token[] {
  const out: Token[] = [];
  const re = /\s+|[A-Za-z0-9_]+|[^\sA-Za-z0-9_]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    out.push({ start: match.index, end: match.index + match[0].length });
  }
  return out;
}

/**
 * 把未匹配的 token 合并成区间，并丢掉「只含空白」的区间。
 *
 * 缩进从 2 空格改 4 空格时，整行的 token 会全部错位 —— 若不丢空白区间，
 * 这一行会被整条高亮，反而看不出真正改了哪个词。
 */
function collectMarks(text: string, tokens: Token[], keep: boolean[]): Marks {
  const marks: Marks = [];
  let i = 0;
  while (i < tokens.length) {
    if (keep[i]) {
      i += 1;
      continue;
    }
    const start = i;
    while (i < tokens.length && !keep[i]) i += 1;
    const from = tokens[start]!.start;
    const to = tokens[i - 1]!.end;
    if (text.slice(from, to).trim() === '') continue;
    marks.push([from, to]);
  }
  return marks;
}

/**
 * 词级差异：返回两侧「真正变了」的字符区间。
 *
 * 用 LCS 而不是逐前缀/后缀裁剪：`foo(a, b)` → `foo(b, a)` 这种换位，
 * 前后缀法会把整行都算成变化，LCS 能只标出交换的那两段。
 * token 超过 400 的行走整体标色 —— 行内 DP 是 O(n·m)，超长行（压缩后的 JS）
 * 会拖住渲染线程，而那种行本来也读不出细节。
 */
export function wordDiff(oldText: string, newText: string, maxTokens = 400): { old: Marks; new: Marks } {
  const a = tokenize(oldText);
  const b = tokenize(newText);
  if (a.length === 0 || b.length === 0 || a.length > maxTokens || b.length > maxTokens) {
    return {
      old: oldText.length > 0 ? [[0, oldText.length]] : [],
      new: newText.length > 0 ? [[0, newText.length]] : [],
    };
  }

  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const same = oldText.slice(a[i]!.start, a[i]!.end) === newText.slice(b[j]!.start, b[j]!.end);
      dp[i]![j] = same ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }

  const keepA = new Array<boolean>(n).fill(false);
  const keepB = new Array<boolean>(m).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const same = oldText.slice(a[i]!.start, a[i]!.end) === newText.slice(b[j]!.start, b[j]!.end);
    if (same) {
      keepA[i] = true;
      keepB[j] = true;
      i += 1;
      j += 1;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      i += 1;
    } else {
      j += 1;
    }
  }

  return { old: collectMarks(oldText, a, keepA), new: collectMarks(newText, b, keepB) };
}

/**
 * 两行的相似度（0~1）：按词 token 的 LCS 长度 / 较长一行的 token 数。
 *
 * 为什么需要它：unified diff 只告诉我们「这几行删了、那几行加了」，并不说谁对应谁。
 * 一块 8 删 9 增的整段重写，若按下标配对，`const from = page * pageSize;` 会被配到
 * 它上面那行 `if (page <= 1) page = 1;` —— 读者一眼看过去全是错位的。
 */
function lineSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const ta = tokenize(a).map((token) => a.slice(token.start, token.end)).filter((s) => s.trim() !== '');
  const tb = tokenize(b).map((token) => b.slice(token.start, token.end)).filter((s) => s.trim() !== '');
  if (ta.length === 0 || tb.length === 0) return 0;
  if (ta.length * tb.length > 40000) return 0;

  const n = ta.length;
  const m = tb.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i]![j] = ta[i] === tb[j]
        ? dp[i + 1]![j + 1]! + 1
        : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  return dp[0]![0]! / Math.max(n, m);
}

/** 低于这个相似度就不配对：宁可在左右各留一个空位，也不要把无关的两行并排放。 */
const PAIR_THRESHOLD = 0.3;

/**
 * 块内配对：找一个**保序**的最大权重匹配（加权 LCS）。
 *
 * 必须保序 —— 行号要单调递增，否则左右两列的行号会交叉。所以不能用「按相似度排序
 * 再贪心」，那会配出 (3,7) 和 (5,2) 这种交叉对。DP 是 O(n·m)，块内通常不到 50 行。
 */
function pairBlock(dels: DiffRow[], adds: DiffRow[]): Array<[number, number]> {
  const n = dels.length;
  const m = adds.length;
  const score: number[][] = [];
  for (let i = 0; i < n; i += 1) {
    score.push([]);
    for (let j = 0; j < m; j += 1) {
      score[i]!.push(lineSimilarity(dels[i]!.text, adds[j]!.text));
    }
  }

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  /*
   * 位置惩罚：相似度打平时优先配「离得近」的两行。
   *
   * 典型场景是 `old1()` / `old2()` 两条删除对一条 `new1()`：两边相似度完全相等
   * （括号和分号都相同），纯按权重 DP 会配到 old2 —— 分数一样，但读起来是错的。
   * 0.002 足够打破平局，又不会压过任何真实的相似度差异（相邻两档至少差 0.05）。
   */
  const weighted = (i: number, j: number): number =>
    score[i]![j]! - 0.002 * Math.abs(i - j);

  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      let best = Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);
      if (score[i - 1]![j - 1]! >= PAIR_THRESHOLD) {
        best = Math.max(best, dp[i - 1]![j - 1]! + weighted(i - 1, j - 1));
      }
      dp[i]![j] = best;
    }
  }

  const pairs: Array<[number, number]> = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const s = score[i - 1]![j - 1]!;
    if (s >= PAIR_THRESHOLD && Math.abs(dp[i]![j]! - (dp[i - 1]![j - 1]! + weighted(i - 1, j - 1))) < 1e-9) {
      pairs.push([i - 1, j - 1]);
      i -= 1;
      j -= 1;
    } else if (dp[i - 1]![j]! >= dp[i]![j - 1]!) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  return pairs.reverse();
}
export function toSideBySide(rows: DiffRow[]): SbsRow[] {
  const out: SbsRow[] = [];
  let i = 0;

  while (i < rows.length) {
    const row = rows[i]!;

    if (row.kind === 'hunk' || row.kind === 'meta') {
      out.push({ type: row.kind, text: row.text, left: EMPTY_CELL, right: EMPTY_CELL });
      i += 1;
      continue;
    }

    if (row.kind === 'ctx') {
      out.push({
        type: 'pair',
        left: { kind: 'ctx', text: row.text, no: row.oldNo ?? null },
        right: { kind: 'ctx', text: row.text, no: row.newNo ?? null },
      });
      i += 1;
      continue;
    }

    // 连续的 -/+ 块（顺序不做假设：先收齐，再各取各的）。
    const dels: DiffRow[] = [];
    const adds: DiffRow[] = [];
    while (i < rows.length && (rows[i]!.kind === 'del' || rows[i]!.kind === 'add')) {
      const cur = rows[i]!;
      if (cur.kind === 'del') dels.push(cur);
      else adds.push(cur);
      i += 1;
    }

    const pairs = pairBlock(dels, adds);
    let di = 0;
    let ai = 0;

    for (const [pi, pj] of pairs) {
      // 配对之间的「落单行」各自占一行：左边红、右边空（或反过来）。
      while (di < pi) {
        out.push({ type: 'pair', left: delCell(dels[di]!), right: EMPTY_CELL });
        di += 1;
      }
      while (ai < pj) {
        out.push({ type: 'pair', left: EMPTY_CELL, right: addCell(adds[ai]!) });
        ai += 1;
      }
      const del = dels[pi]!;
      const add = adds[pj]!;
      const words = wordDiff(del.text, add.text);
      out.push({
        type: 'pair',
        left: delCell(del, words.old),
        right: addCell(add, words.new),
      });
      di = pi + 1;
      ai = pj + 1;
    }

    while (di < dels.length) {
      out.push({ type: 'pair', left: delCell(dels[di]!), right: EMPTY_CELL });
      di += 1;
    }
    while (ai < adds.length) {
      out.push({ type: 'pair', left: EMPTY_CELL, right: addCell(adds[ai]!) });
      ai += 1;
    }
  }

  return out;
}

/** 统计增删行数，给比对窗口的标题栏用。 */
export function countChanges(rows: DiffRow[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const row of rows) {
    if (row.kind === 'add') added += 1;
    else if (row.kind === 'del') removed += 1;
  }
  return { added, removed };
}

