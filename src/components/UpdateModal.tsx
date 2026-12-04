import { useApp } from '@/store';
import { relTime } from '@/lib/format';
import { Icon } from './Icons';
import { Modal } from './Modal';

export function UpdateModal() {
  const wc = useApp((state) => state.wc);
  const preview = useApp((state) => state.updatePreview);
  const busy = useApp((state) => state.busy);
  const closeModal = useApp((state) => state.closeModal);
  const runUpdate = useApp((state) => state.runUpdate);
  const status = useApp((state) => state.status);

  if (!wc) return null;

  const conflicts = (status?.changes ?? []).filter(
    (change) => change.status === 'C' || change.treeConflicted,
  ).length;
  const upToDate = preview !== null && !preview.loading && preview.serverRevision !== null && preview.serverRevision <= wc.revision;
  const fileCount = preview?.revisions.reduce((sum, revision) => sum + revision.files.length, 0) ?? 0;
  const canRun = Boolean(
    preview && !preview.loading && !preview.error && !upToDate && !busy,
  );

  return (
    <Modal
      title="更新工作副本"
      subtitle="把服务器上的新修订合进工作副本。本地改动会保留，冲突留给你决定。"
      onClose={closeModal}
      footer={
        <>
          <span className="foot-note">
            <Icon name="info" size={12} />
            使用 svn update --accept postpone，不替你选边。
          </span>
          <button className="btn" onClick={closeModal}>
            取消
          </button>
          <button
            className="btn is-primary"
            disabled={!canRun}
            onClick={() => void runUpdate()}
          >
            {busy
              ? '更新中…'
              : upToDate
                ? '已是最新'
                : preview?.serverRevision
                  ? `更新到 r${preview.serverRevision}`
                  : '更新'}
          </button>
        </>
      }
    >
      <div className="up-top">
        <span className="up-rev">r{wc.revision}</span>
        <span className="up-arrow">→</span>
        <span className="up-rev" style={{ color: 'var(--accent)' }}>
          {preview?.serverRevision ? `r${preview.serverRevision}` : 'r?'}
        </span>
        <div className="up-stats">
          {preview && !preview.loading ? (
            <>
              <span className="chip-soft">{preview.revisions.length} 个修订</span>
              <span className="chip-soft">{fileCount} 个文件</span>
            </>
          ) : null}
        </div>
      </div>

      {preview?.loading ? <div className="up-loading">正在核对服务器版本…</div> : null}

      {preview?.error ? (
        <div className="up-warn">
          <Icon name="warn" size={13} />
          <span>无法检查服务器：{preview.error}</span>
        </div>
      ) : null}

      {upToDate ? (
        <div className="up-empty">
          工作副本已经是服务器最新（r{wc.revision}），没有可更新的内容。
        </div>
      ) : null}

      {preview && !preview.loading && !preview.error && preview.revisions.length > 0 ? (
        <>
          <div className="up-list">
            {preview.revisions.map((revision) => (
              <div className="up-item" key={revision.revision}>
                <span className="rev">r{revision.revision}</span>
                <span className="msg" title={revision.msg}>
                  {revision.msg.split('\n')[0] || '(无提交信息)'}
                </span>
                <span className="who">
                  {revision.author || '—'} · {relTime(revision.ts)}
                </span>
              </div>
            ))}
          </div>

          <div className="up-impact">
            <span>影响文件</span>
            <span className="chip-soft">{fileCount} 个</span>
            {conflicts > 0 ? <span className="chip-soft">本地已有 {conflicts} 个冲突</span> : null}
            {wc.mixed ? <span className="chip-soft">混合修订</span> : null}
          </div>

          {conflicts > 0 ? (
            <div className="up-warn">
              <Icon name="warn" size={13} />
              <span>本地已有未解决冲突，更新可能跳过这些文件；建议先解决再更新。</span>
            </div>
          ) : null}

          <div className="up-note">
            <b>更新会改动的已纳入文件会自动移回「未纳入」</b>
            ，避免把更新前的旧内容提交上去。更新包含外部链接（externals）。
          </div>
        </>
      ) : null}
    </Modal>
  );
}
