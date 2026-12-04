export interface DiffRow {
  kind: 'meta' | 'hunk' | 'add' | 'del' | 'ctx';
  text: string;
  oldNo?: number;
  newNo?: number;
}

/** 把 unified diff 拆成可渲染的行；行号从 hunk 头推算。 */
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
