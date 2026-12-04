import { useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { useApp } from '@/store';
import { Icon } from './Icons';
import { Modal } from './Modal';

export function CheckoutModal() {
  const closeModal = useApp((state) => state.closeModal);
  const checkout = useApp((state) => state.checkout);
  const busy = useApp((state) => state.busy);

  const [url, setUrl] = useState('');
  const [dir, setDir] = useState('');
  const [depth, setDepth] = useState('infinity');

  const browse = async (): Promise<void> => {
    const picked = await open({ directory: true, multiple: false, title: '选择检出目录' });
    if (typeof picked === 'string') setDir(picked);
  };

  return (
    <Modal
      title="检出仓库"
      subtitle="从 SVN 仓库取出一个工作副本。检出后的目录就是工作副本根。"
      onClose={closeModal}
      footer={
        <>
          <span className="foot-note">
            <Icon name="info" size={12} />
            目标目录必须为空；检出会创建 .svn 元数据。
          </span>
          <button className="btn" onClick={closeModal}>
            取消
          </button>
          <button
            className="btn is-primary"
            disabled={Boolean(busy)}
            onClick={() => void checkout(url, dir, depth)}
          >
            {busy ? '检出中…' : '检出'}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="ck-url">仓库 URL</label>
        <div className="input">
          <Icon name="cloud" />
          <input
            id="ck-url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://svn.example.com/repos/project/trunk"
            spellCheck={false}
          />
        </div>
        <div className="hint">支持 http / https / svn / svn+ssh / file</div>
      </div>

      <div className="field">
        <label htmlFor="ck-dir">检出到</label>
        <div className="input">
          <Icon name="folder" />
          <input
            id="ck-dir"
            value={dir}
            onChange={(event) => setDir(event.target.value)}
            placeholder="选择一个空目录"
            spellCheck={false}
          />
          <button className="btn sm" style={{ height: 26 }} onClick={() => void browse()}>
            浏览…
          </button>
        </div>
      </div>

      <div className="field">
        <label htmlFor="ck-depth">深度</label>
        <select
          id="ck-depth"
          className="select"
          value={depth}
          onChange={(event) => setDepth(event.target.value)}
        >
          <option value="infinity">全递归（包含子目录）</option>
          <option value="empty">仅此目录（空目录）</option>
          <option value="files">仅文件（不含子目录）</option>
        </select>
      </div>

      <div className="up-note">
        检出会把仓库里的目录复制到本地，并在目录里写入 <b>.svn</b> 元数据；
        之后所有更新、提交、历史都以这个目录为根。
      </div>
    </Modal>
  );
}
