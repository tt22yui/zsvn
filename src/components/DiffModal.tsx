import { useApp } from '@/store';
import { DiffBody } from './DiffBody';
import { Icon } from './Icons';
import { Modal } from './Modal';

export function DiffModal() {
  const closeModal = useApp((state) => state.closeModal);
  const diff = useApp((state) => state.modalDiff);
  const loading = useApp((state) => state.modalDiffLoading);
  const title = useApp((state) => state.modalDiffTitle);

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
            {diff?.truncated ? '内容过大，已截断。' : 'svn diff --internal-diff'}
          </span>
          <button className="btn" onClick={closeModal}>
            关闭
          </button>
        </>
      }
    >
      <div className="diff modal-diff allow-select">
        {loading ? (
          <div className="pv-empty">正在读取差异…</div>
        ) : diff?.binary ? (
          <div className="pv-empty">二进制文件，不展示文本差异。</div>
        ) : (
          <DiffBody unified={diff?.unified ?? ''} emptyText="没有可展示的差异。" />
        )}
      </div>
    </Modal>
  );
}
