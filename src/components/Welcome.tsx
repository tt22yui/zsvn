import { open } from '@tauri-apps/plugin-dialog';
import { useApp } from '@/store';
import { BrandMark, Icon } from './Icons';

export function Welcome() {
  const probe = useApp((state) => state.probe);
  const openWc = useApp((state) => state.openWc);
  const openModal = useApp((state) => state.openModal);

  const pick = async (): Promise<void> => {
    const picked = await open({
      directory: true,
      multiple: false,
      title: '打开 SVN 工作副本',
    });
    if (typeof picked === 'string') {
      void openWc(picked);
    }
  };

  return (
    <div className="welcome" data-region="I">
      <div className="welcome-card">
        <BrandMark size={44} />
        <h1>zsvn</h1>
        <p className="welcome-sub">把更新、提交、历史压进一屏的开源 SVN 客户端。</p>

        <div className="welcome-actions">
          <button className="btn is-primary" onClick={() => void pick()}>
            <Icon name="folder" />
            打开工作副本
          </button>
          <button className="btn" onClick={() => openModal('checkout')}>
            <Icon name="down" />
            检出仓库
          </button>
        </div>

        {probe && !probe.found ? (
          <div className="welcome-warn">
            <Icon name="warn" size={14} />
            <span>
              没有找到 svn 命令行。请安装 TortoiseSVN，并在安装时勾选
              <b> command line client tools</b>。
            </span>
          </div>
        ) : (
          <div className="welcome-meta">
            {probe?.found ? `svn ${probe.version}` : '正在检查 svn…'}
          </div>
        )}

        <div className="welcome-points">
          <span>只做更新 / 提交 / 历史</span>
          <span>分支就是目录</span>
          <span>纯本地 · 无账号 · 无遥测</span>
        </div>
      </div>
    </div>
  );
}
