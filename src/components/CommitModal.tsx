import { useApp } from '@/store';
import { statusTone } from '@/lib/format';
import { Icon } from './Icons';
import { Modal } from './Modal';

export function CommitModal() {
  const wc = useApp((state) => state.wc);
  const status = useApp((state) => state.status);
  const stage = useApp((state) => state.stage);
  const commitMsg = useApp((state) => state.commitMsg);
  const setMessage = useApp((state) => state.setMessage);
  const commit = useApp((state) => state.commit);
  const busy = useApp((state) => state.busy);
  const closeModal = useApp((state) => state.closeModal);
  const openModal = useApp((state) => state.openModal);
  const serverRevision = useApp((state) => state.serverRevision);

  if (!wc) return null;

  const changes = (status?.changes ?? []).filter((change) => !change.isDir);
  const staged = changes.filter((change) => stage.includes(change.path));
  const conflicts = changes.filter(
    (change) => change.status === 'C' || change.treeConflicted,
  ).length;
  const outOfDate = serverRevision !== null && serverRevision > wc.revision;
  const canCommit = Boolean(staged.length > 0 && commitMsg.trim() && !busy);

  return (
    <Modal
      title={`提交${staged.length > 0 ? ` ${staged.length} 个文件` : ''}`}
      subtitle="只有列出的文件会被提交；提交在服务器上是一次原子事务。"
      onClose={closeModal}
      footer={
        <>
          <span className="foot-note">
            <Icon name="info" size={12} />
            svn commit 成功后会解析 Committed revision N 才判定成功。
          </span>
          <button className="btn" onClick={closeModal}>
            取消
          </button>
          <button
            className="btn is-primary"
            disabled={!canCommit}
            onClick={() => void commit()}
            title={
              staged.length === 0
                ? '先勾选要提交的文件'
                : !commitMsg.trim()
                  ? '先填写提交信息'
                  : '提交已纳入的文件'
            }
          >
            {busy ? '提交中…' : `提交 ${staged.length} 个文件`}
          </button>
        </>
      }
    >
      {conflicts > 0 ? (
        <div className="cm-warn">
          <Icon name="warn" size={13} />
          <span>{conflicts} 个冲突文件未纳入提交：先在冲突列表里处理。</span>
          <button className="link" onClick={() => openModal('conflict')}>
            去解决
          </button>
        </div>
      ) : null}

      {outOfDate ? (
        <div className="cm-warn is-warn">
          <Icon name="warn" size={13} />
          <span>
            工作副本基于 r{wc.revision}，服务器已到 r{serverRevision}，提交可能被拒绝（E155011）。
          </span>
          <button className="link" onClick={() => openModal('update')}>
            先更新
          </button>
        </div>
      ) : null}

      <div className="cm-list">
        {staged.map((change) => (
          <div className="frow" key={change.path}>
            <span className={`st ${statusTone(change.status)}`}>{change.status}</span>
            <Icon name="file" className="fi" />
            <span className="fp">{change.path}</span>
            <span className="fstat">{change.status === '?' ? '新增' : ''}</span>
          </div>
        ))}
        {staged.length === 0 ? <div className="empty-hint">还没有勾选文件。</div> : null}
      </div>

      <label htmlFor="cm-msg" className="field-label">
        提交信息
      </label>
      <textarea
        id="cm-msg"
        className="cm-msg"
        value={commitMsg}
        onChange={(event) => setMessage(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            if (canCommit) void commit();
          }
        }}
        placeholder="说明这次改了什么"
        spellCheck={false}
      />

      <div className="cm-checks">
        <span className={`cm-check ${commitMsg.trim() ? 'ok' : 'warn'}`}>
          <Icon name={commitMsg.trim() ? 'check' : 'warn'} size={12} />
          提交信息{commitMsg.trim() ? '已填写' : '未填写'}
        </span>
        <span className={`cm-check ${staged.length > 0 ? 'ok' : 'warn'}`}>
          <Icon name={staged.length > 0 ? 'check' : 'warn'} size={12} />
          {staged.length} 个文件已纳入
        </span>
        <span className={`cm-check ${conflicts > 0 ? 'warn' : 'ok'}`}>
          <Icon name={conflicts > 0 ? 'warn' : 'check'} size={12} />
          {conflicts > 0 ? `${conflicts} 个冲突未纳入` : '没有冲突'}
        </span>
        <span className={`cm-check ${outOfDate ? 'warn' : 'ok'}`}>
          <Icon name={outOfDate ? 'warn' : 'check'} size={12} />
          {outOfDate ? '工作副本已过期' : '工作副本未过期'}
        </span>
      </div>
    </Modal>
  );
}
