import { useApp } from '@/store';
import { baseName } from '@/lib/format';
import { Icon } from './Icons';

export function StatusBar() {
  const wc = useApp((state) => state.wc);
  const status = useApp((state) => state.status);
  const stage = useApp((state) => state.stage);
  const serverRevision = useApp((state) => state.serverRevision);

  if (!wc) return null;

  const changes = (status?.changes ?? []).filter((change) => !change.isDir);
  const staged = changes.filter((change) => stage.includes(change.path)).length;
  const unstaged = changes.length - staged;
  const conflicts = changes.filter(
    (change) => change.status === 'C' || change.treeConflicted,
  ).length;

  return (
    <footer className="statusbar" data-region="F">
      <span className="sb-item">
        <Icon name="folder" size={12} />
        <b>{baseName(wc.wcRoot)}</b>
      </span>
      <span className="sb-item mono">r{wc.revision}</span>
      {serverRevision !== null ? (
        <span className="sb-item">
          <span className={serverRevision > wc.revision ? 'dot warn' : 'dot ok'} />
          服务器 r{serverRevision}
        </span>
      ) : null}
      {wc.mixed ? <span className="sb-item warn">混合修订</span> : null}
      <span className="sb-item">
        待提交 <span className="num">{staged}</span>
      </span>
      <span className="sb-item">
        未纳入 <span className="num">{unstaged}</span>
      </span>
      {conflicts > 0 ? (
        <span className="sb-item warn">
          <span className="dot warn" />
          冲突 <span className="num">{conflicts}</span>
        </span>
      ) : null}
      <div className="right">
        <span
          className="mono"
          title="本机 svn 命令行版本"
          data-tip-card
          data-tip-sub="客户端只调用 svn CLI，不自带 libsvn"
          data-tip-code="svn --version --quiet"
        >
          svn {wc.svnVersion || '—'}
        </span>
        <span>v{__APP_VERSION__}</span>
        <span className="mono sb-path" title={wc.wcRoot}>
          {wc.wcRoot}
        </span>
      </div>
    </footer>
  );
}
