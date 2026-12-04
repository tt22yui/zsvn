import { useState } from 'react';
import { ipc } from '@/lib/ipc';
import { useApp } from '@/store';
import { Icon } from './Icons';
import { Modal } from './Modal';

export function ConflictModal() {
  const wc = useApp((state) => state.wc);
  const status = useApp((state) => state.status);
  const closeModal = useApp((state) => state.closeModal);
  const openDiff = useApp((state) => state.openDiff);
  const resolveConflict = useApp((state) => state.resolveConflict);
  const pushToast = useApp((state) => state.pushToast);
  const [armed, setArmed] = useState<string | null>(null);

  if (!wc) return null;

  const conflicts = (status?.changes ?? []).filter(
    (change) => change.status === 'C' || change.treeConflicted,
  );

  const openFolder = (): void => {
    void ipc
      .openFolder(wc.wcRoot)
      .catch(() => pushToast({ kind: 'warn', text: '无法打开文件管理器' }));
  };

  return (
    <Modal
      title={`冲突${conflicts.length > 0 ? ` · ${conflicts.length} 个文件` : ''}`}
      subtitle="v1 不内置三栏合并编辑器：在外部编辑器解决后回来标记为已解决。"
      onClose={closeModal}
      footer={
        <>
          <span className="foot-note">
            <Icon name="info" size={12} />
            标记会保留当前文件内容（包括尚未清理的冲突标记）。
          </span>
          <button className="btn" onClick={openFolder}>
            <Icon name="folder" size={13} />
            打开工作副本目录
          </button>
          <button className="btn" onClick={closeModal}>
            关闭
          </button>
        </>
      }
    >
      {conflicts.length === 0 ? (
        <div className="up-empty">当前没有冲突文件。</div>
      ) : (
        <div className="cf-list-modal">
          {conflicts.map((conflict) => (
            <div className="cf-row" key={conflict.path}>
              <div className="cf-main">
                <span className="st st-c">C</span>
                <div>
                  <div className="mono">{conflict.path}</div>
                  <div className="cf-sub">
                    {conflict.treeConflicted ? '树冲突' : '内容/属性冲突'}
                    {conflict.conflictCopies.length > 0
                      ? ` · ${conflict.conflictCopies.length} 个冲突副本`
                      : ''}
                  </div>
                </div>
              </div>
              <div className="cf-actions">
                <button className="btn sm" onClick={() => void openDiff(conflict.path)}>
                  看差异
                </button>
                <button
                  className={`btn sm ${armed === conflict.path ? 'is-danger' : ''}`}
                  onClick={() => {
                    if (armed !== conflict.path) {
                      setArmed(conflict.path);
                      return;
                    }
                    setArmed(null);
                    void resolveConflict(conflict.path);
                  }}
                >
                  {armed === conflict.path ? '再点一次确认' : '标记为已解决'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
