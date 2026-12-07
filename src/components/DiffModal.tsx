import { useMemo, useState } from 'react';
import { useApp } from '@/store';
import { countChanges, parseUnified } from '@/lib/diff';
import { DiffBody } from './DiffBody';
import { Icon } from './Icons';
import { Modal } from './Modal';
import { SideDiff } from './SideDiff';

/** 超过这个行数就退回单列：并排每个改动行要画四格，两万节点会把滚动拖住。 */
const SBS_LIMIT = 2000;

export function DiffModal() {
  const closeModal = useApp((state) => state.closeModal);
  const diff = useApp((state) => state.modalDiff);
  const loading = useApp((state) => state.modalDiffLoading);
  const title = useApp((state) => state.modalDiffTitle);
  const [mode, setMode] = useState<'sbs' | 'unified'>('sbs');

  const unified = diff?.unified ?? '';
  const stats = useMemo(() => {
    const rows = parseUnified(unified);
    return { ...countChanges(rows), rows: rows.length };
  }, [unified]);

  const tooBig = stats.rows > SBS_LIMIT;
  const view = tooBig ? 'unified' : mode;

  return (
    <Modal
      title={`比对 · ${title || '文件差异'}`}
      subtitle="只读，不会修改工作副本。"
      onClose={closeModal}
      className="diff-dlg"
      footer={
        <>
          <span className="foot-note">
            <Icon name="info" size={12} />
            {diff?.truncated
              ? '内容过大，已截断。'
              : tooBig
                ? `改动较多，已退回单列（超过 ${SBS_LIMIT} 行）。`
                : 'svn diff --internal-diff'}
          </span>
          <button className="btn" onClick={closeModal}>
            关闭
          </button>
        </>
      }
    >
      <div className="diff-bar">
        <div className="seg" role="group" aria-label="差异视图">
          <button
            className={view === 'sbs' ? 'is-on' : ''}
            disabled={tooBig}
            onClick={() => setMode('sbs')}
          >
            并排
          </button>
          <button
            className={view === 'unified' ? 'is-on' : ''}
            onClick={() => setMode('unified')}
          >
            单列
          </button>
        </div>
        <span className="diff-stat">
          <span className="add">+{stats.added}</span>
          <span className="del">−{stats.removed}</span>
        </span>
      </div>
      <div className="diff modal-diff allow-select">
        {loading ? (
          <div className="pv-empty">正在读取差异…</div>
        ) : diff?.binary ? (
          <div className="pv-empty">二进制文件，不展示文本差异。</div>
        ) : view === 'sbs' ? (
          <SideDiff unified={unified} emptyText="没有可展示的差异。" />
        ) : (
          <DiffBody unified={unified} emptyText="没有可展示的差异。" />
        )}
      </div>
    </Modal>
  );
}
