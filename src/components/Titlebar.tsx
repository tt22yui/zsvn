import { getCurrentWindow } from '@tauri-apps/api/window';
import { open } from '@tauri-apps/plugin-dialog';
import { useApp } from '@/store';
import { baseName, branchLabel } from '@/lib/format';
import type { Theme } from '@/lib/types';
import { BrandMark, Icon } from './Icons';

const THEMES: Theme[] = ['dark', 'light', 'warm'];

export function Titlebar({ maximized }: { maximized: boolean }) {
  const wc = useApp((state) => state.wc);
  const theme = useApp((state) => state.theme);
  const setTheme = useApp((state) => state.setTheme);
  const openWc = useApp((state) => state.openWc);
  const closeWc = useApp((state) => state.closeWc);
  const openModal = useApp((state) => state.openModal);

  const name = wc ? baseName(wc.wcRoot) : '';
  const branch = wc ? branchLabel(wc) : '';
  const tabLabel = wc ? (branch && branch !== name ? `${name} · ${branch}` : name) : '';

  const pickWorkingCopy = async (): Promise<void> => {
    const picked = await open({
      directory: true,
      multiple: false,
      title: '打开 SVN 工作副本',
    });
    if (typeof picked === 'string') {
      void openWc(picked);
    }
  };

  const cycleTheme = (): void => {
    const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] as Theme;
    setTheme(next);
  };

  const win = getCurrentWindow();
  const control = (action: () => Promise<void>): void => {
    void action().catch(() => undefined);
  };

  const onTitlebarDoubleClick = (event: React.MouseEvent<HTMLElement>): void => {
    const target = event.target as HTMLElement;
    if (target.closest('button, input, textarea, select, .tab')) return;
    void win.toggleMaximize().catch(() => undefined);
  };

  return (
    <header
      className="titlebar"
      data-region="A"
      // 最大化态的拖拽白名单：只有这里面的空白能拖窗口。
      data-drag-region
      onDoubleClick={onTitlebarDoubleClick}
    >
      <div className="brand">
        <BrandMark />
      </div>

      <div className="tabs" role="tablist" aria-label="工作副本">
        {wc ? (
          <div className="tab is-on" role="tab" aria-selected="true">
            <span className="tab-vcs" title="SVN 工作副本">
              S
            </span>
            <span className="tab-name">{tabLabel}</span>
            <button type="button" className="tab-x" title="关闭工作副本" aria-label="关闭工作副本" onClick={closeWc}>
              <Icon name="x" size={11} />
            </button>
          </div>
        ) : null}
        <button type="button" className="tab-add" title="打开工作副本" aria-label="打开工作副本" onClick={() => void pickWorkingCopy()}>
          <Icon name="plus" size={13} />
        </button>
        <div className="drag-space" />
      </div>

      <div className="title-right">
        <button type="button" className="icon-btn" title="深色 / 石墨 / 暖沙" aria-label="切换主题" onClick={cycleTheme}>
          {theme === 'dark' ? <Icon name="moon" /> : <Icon name="sun" />}
        </button>
        <button type="button" className="icon-btn" title="设置" aria-label="设置" onClick={() => openModal('settings')}>
          <Icon name="gear" />
        </button>
        <button
          type="button"
          className="wctl"
          title="最小化"
          aria-label="最小化"
          onClick={() => control(() => win.minimize())}
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M1 5h8" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
        <button
          type="button"
          className="wctl"
          title={maximized ? '还原' : '最大化'}
          aria-label={maximized ? '还原' : '最大化'}
          onClick={() => control(() => win.toggleMaximize())}
        >
          {maximized ? (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1">
              <rect x="2.5" y="1.5" width="6" height="6" />
              <path d="M1.5 3.5v5h5" />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10">
              <rect x="1.5" y="1.5" width="7" height="7" fill="none" stroke="currentColor" strokeWidth="1" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="wctl close"
          title="关闭"
          aria-label="关闭"
          onClick={() => control(() => win.close())}
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.1" />
          </svg>
        </button>
      </div>
    </header>
  );
}
