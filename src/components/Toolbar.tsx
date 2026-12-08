import { useApp } from '@/store';
import { baseName, branchLabel, relTime } from '@/lib/format';
import { focusCommitBoxSoon } from '@/lib/focus-commit';
import { Icon } from './Icons';

export function Toolbar() {
  const wc = useApp((state) => state.wc);
  const status = useApp((state) => state.status);
  const stage = useApp((state) => state.stage);
  const log = useApp((state) => state.log);
  const view = useApp((state) => state.view);
  const setView = useApp((state) => state.setView);
  const busy = useApp((state) => state.busy);
  const refresh = useApp((state) => state.refresh);
  const openModal = useApp((state) => state.openModal);
  const lastUpdatedAt = useApp((state) => state.lastUpdatedAt);
  const serverRevision = useApp((state) => state.serverRevision);

  if (!wc) return null;

  const changes = (status?.changes ?? []).filter((change) => !change.isDir);
  const staged = changes.filter((change) => stage.includes(change.path));
  const incoming =
    serverRevision !== null && serverRevision > wc.revision ? serverRevision - wc.revision : 0;
  const lastCommit = log.find((revision) => revision.revision === wc.revision);
  const lastCommitAt = lastCommit?.ts ?? wc.lastChangedAt;

  return (
    <div className="toolbar" data-region="B">
      <div className="toolbar-left">
        <span
          className="wc-chip"
          title="当前工作副本"
          data-tip-card
          data-tip-sub="SVN 没有分支对象：trunk 只是仓库里的一个目录，分支与标签都是目录的复制。"
        >
          <Icon name="folder" />
          <b>{baseName(wc.wcRoot)}</b>
          {branchLabel(wc) && branchLabel(wc) !== baseName(wc.wcRoot) ? (
            <>
              <span className="slash">/</span>
              <span className="cur">{branchLabel(wc)}</span>
            </>
          ) : null}
        </span>
        <button
          className="rev-chip"
          title={
            serverRevision !== null
              ? `工作副本 r${wc.revision} · 服务器 r${serverRevision}`
              : `工作副本 r${wc.revision}`
          }
          data-tip-sub="工作副本修订来自 svn info，服务器修订来自 svn status -u"
        >
          <span className={incoming > 0 ? 'dot warn' : 'dot ok'} />
          r{wc.revision}
        </button>
        {incoming > 0 ? (
          <button className="link" onClick={() => openModal('update')} title="预览服务器上的新修订">
            服务器 r{serverRevision}
          </button>
        ) : null}
        <span className="meta-sep" />
        <span className="meta">
          {wc.externals.length > 0 ? `${wc.externals.length} 个外链` : '无外链'}
        </span>
      </div>

      <div className="toolbar-center">
        <div className="view-switch" role="group" aria-label="视图">
          <button
            className={`vs-btn ${view === 'changes' ? 'is-on' : ''}`}
            onClick={() => setView('changes')}
          >
            变更 <span className="tab-badge">{changes.length}</span>
          </button>
          <button
            className={`vs-btn ${view === 'history' ? 'is-on' : ''}`}
            onClick={() => setView('history')}
          >
            历史
          </button>
        </div>

        <div className="tool-split">
          <button
            className="btn tool-2l"
            disabled={Boolean(busy)}
            onClick={() => openModal('update')}
            title="把工作副本更新到服务器最新"
            data-tip-sub="保留本地改动，冲突留给你决定"
          >
            <Icon name="down" size={16} />
            <span className="tl">
              <span className="tl-cap">{lastUpdatedAt ? relTime(lastUpdatedAt) : '尚未更新'}</span>
              <span className="tl-main">
                更新 {incoming > 0 ? <span className="tl-n">{incoming}</span> : null}
              </span>
            </span>
          </button>
          <button className="tool-caret" title="更新选项" onClick={() => openModal('update')}>
            <Icon name="chev" size={12} />
          </button>
        </div>

        <button
          className="btn tool-2l is-solo"
          disabled={Boolean(busy)}
          onClick={() => {
            if (view !== 'changes') {
              setView('changes');
            }
            focusCommitBoxSoon();
          }}
          title="把光标放到右栏的提交信息框"
          data-tip-key="Ctrl+K"
        >
          <Icon name="check" size={16} />
          <span className="tl">
            <span className="tl-cap">{relTime(lastCommitAt) || '暂无提交'}</span>
            <span className="tl-main">
              提交 {staged.length > 0 ? <span className="tl-n">{staged.length}</span> : null}
            </span>
          </span>
        </button>
      </div>

      <div className="toolbar-right">
        <button
          className="icon-btn"
          title="刷新"
          data-tip-key="F5"
          disabled={Boolean(busy)}
          onClick={() => void refresh()}
        >
          <Icon name="refresh" />
        </button>
      </div>
    </div>
  );
}
