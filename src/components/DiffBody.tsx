import { useMemo } from 'react';
import { parseUnified } from '@/lib/diff';

export function DiffBody({ unified, emptyText }: { unified: string; emptyText: string }) {
  const rows = useMemo(() => parseUnified(unified), [unified]);

  if (!unified.trim()) {
    return <div className="pv-empty">{emptyText}</div>;
  }

  return (
    <div className="allow-select">
      {rows.map((row, index) => {
        if (row.kind === 'hunk') {
          return (
            <div className="dl hunk" key={index}>
              <span className="ln" />
              <span className="sg" />
              <span className="cd">{row.text}</span>
            </div>
          );
        }
        if (row.kind === 'meta') {
          return (
            <div className="dl meta" key={index}>
              <span className="ln" />
              <span className="sg" />
              <span className="cd">{row.text}</span>
            </div>
          );
        }
        return (
          <div
            className={`dl ${row.kind === 'add' ? 'add' : row.kind === 'del' ? 'del' : ''}`}
            key={index}
          >
            <span className="ln">{row.newNo ?? row.oldNo ?? ''}</span>
            <span className="sg">{row.kind === 'add' ? '+' : row.kind === 'del' ? '−' : ''}</span>
            <span className="cd">{row.text}</span>
          </div>
        );
      })}
    </div>
  );
}
