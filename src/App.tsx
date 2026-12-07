import { useEffect } from 'react';
import { useApp } from './store';
import { useWindowDrag } from './hooks/useWindowDrag';
import { useWindowFrame } from './hooks/useWindowFrame';
import { useContextMenuGuard } from './hooks/useContextMenu';
import { focusCommitBoxSoon } from './lib/focus-commit';
import type { Theme } from './lib/types';
import { Titlebar } from './components/Titlebar';
import { Toolbar } from './components/Toolbar';
import { Sidebar } from './components/Sidebar';
import { ChangeList } from './components/ChangeList';
import { ChangesDetail } from './components/ChangesDetail';
import { HistoryList } from './components/HistoryList';
import { RevisionDetail } from './components/RevisionDetail';
import { StatusBar } from './components/StatusBar';
import { Toast } from './components/Toast';
import { ModalHost } from './components/ModalHost';
import { Welcome } from './components/Welcome';
import { ContextMenu } from './components/ContextMenu';
import { TooltipLayer } from './components/TooltipLayer';

const THEMES: Theme[] = ['dark', 'light', 'warm'];

export default function App() {
  const wc = useApp((state) => state.wc);
  const view = useApp((state) => state.view);
  const busy = useApp((state) => state.busy);
  const theme = useApp((state) => state.theme);
  const bootstrap = useApp((state) => state.bootstrap);
  const refresh = useApp((state) => state.refresh);
  const setTheme = useApp((state) => state.setTheme);
  const setView = useApp((state) => state.setView);
  const openModal = useApp((state) => state.openModal);
  const frame = useWindowFrame();

  useWindowDrag({ maximized: frame.maximized });
  useContextMenuGuard();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const typing =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((event.ctrlKey || event.metaKey) && !typing) {
        const key = event.key.toLowerCase();
        if (key === '1') {
          event.preventDefault();
          setView('changes');
          return;
        }
        if (key === '2') {
          event.preventDefault();
          setView('history');
          return;
        }
        if (key === 'u') {
          event.preventDefault();
          openModal('update');
          return;
        }
        if (key === 'k') {
          event.preventDefault();
          setView('changes');
          focusCommitBoxSoon();
          return;
        }
        if (key === ',') {
          event.preventDefault();
          openModal('settings');
          return;
        }
      }

      if (event.key === 'F5') {
        event.preventDefault();
        void refresh();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] as Theme;
        setTheme(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [refresh, setTheme, setView, openModal, theme]);

  return (
    <div className="app" data-region="J">
      <Titlebar maximized={frame.maximized} />
      {wc ? (
        <>
          <Toolbar />
          <div className="body">
            <Sidebar />
            <section className="panel list-panel" data-region="D">
              {view === 'changes' ? <ChangeList /> : <HistoryList />}
            </section>
            <section className="panel detail-panel" data-region="E">
              {view === 'changes' ? <ChangesDetail /> : <RevisionDetail />}
            </section>
          </div>
          <StatusBar />
        </>
      ) : (
        <Welcome />
      )}

      {busy ? (
        <div className="busy-line" title={busy}>
          <span />
        </div>
      ) : null}

      <Toast />
      <ModalHost />
      <ContextMenu />
      <TooltipLayer />
    </div>
  );
}
