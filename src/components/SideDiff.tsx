/**
 * 并排（side-by-side）差异视图。
 *
 * 左列是 BASE，右列是当前文件；删除行在左、新增行在右，同一处改动左右对齐，
 * 行内再按词标出到底改了哪几个字（`lib/diff.ts::wordDiff`）。
 *
 * 单列 unified 的问题是：改一行、看两遍 —— 先读「-」再读「+」，中间隔着别的行，
 * 靠上下文脑补对应关系。并排把「改前 / 改后」放在同一行，是这类工具最直接的收益。
 */
import { useMemo } from 'react';
import { parseUnified, toSideBySide, type Marks, type SbsCell } from '@/lib/diff';

/** 把一段文字按词级区间切成「原样 / 高亮」两种片段。 */
function Highlighted({ text, marks }: { text: string; marks?: Marks }) {
  if (marks === undefined || marks.length === 0) {
    return <>{text}</>;
  }
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  marks.forEach(([from, to], index) => {
    if (from > cursor) {
      parts.push(<span key={`p${index}`}>{text.slice(cursor, from)}</span>);
    }
    parts.push(
      <span className="hl" key={`m${index}`}>
        {text.slice(from, to)}
      </span>,
    );
    cursor = to;
  });
  if (cursor < text.length) {
    parts.push(<span key="tail">{text.slice(cursor)}</span>);
  }
  return <>{parts}</>;
}

function Cell({ cell }: { cell: SbsCell }) {
  return (
    <>
      <span className="sbs-ln">{cell.no ?? ''}</span>
      <span className={`sbs-cell ${cell.kind}`}>
        <Highlighted text={cell.text} marks={cell.marks} />
      </span>
    </>
  );
}

export function SideDiff({ unified, emptyText }: { unified: string; emptyText: string }) {
  const rows = useMemo(() => toSideBySide(parseUnified(unified)), [unified]);

  if (rows.length === 0) {
    return <div className="pv-empty">{emptyText}</div>;
  }

  return (
    <div className="sbs">
      {rows.map((row, index) =>
        row.type === 'pair' ? (
          <div className="sbs-row" key={index}>
            <Cell cell={row.left} />
            <Cell cell={row.right} />
          </div>
        ) : (
          <div className={`sbs-row is-full ${row.type}`} key={index}>
            {row.text}
          </div>
        ),
      )}
    </div>
  );
}
