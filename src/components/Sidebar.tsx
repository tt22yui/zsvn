import { useApp } from '@/store';
import { baseName, relTime } from '@/lib/format';
import { Icon } from './Icons';

export function Sidebar() {
  const wc = useApp((state) => state.wc);
  const filter = useApp((state) => state.filter);
  const setFilter = useApp((state) => state.setFilter);
  const lastUpdatedAt = useApp((state) => state.lastUpdatedAt);
  const serverRevision = useApp((state) => state.serverRevision);
  const pushToast = useApp((state) => state.pushToast);

  if (!wc) return null;

  const copyUrl = (): void => {
    void navigator.clipboard
      .writeText(wc.url)
      .then(() => pushToast({ kind: 'ok', text: '仓库地址已复制' }))
      .catch(() => pushToast({ kind: 'warn', text: '复制失败，请手动选中地址' }));
  };

  return (
    <aside className="sidebar" data-region="C">
      <div className="side-search" data-no-drag>
        <Icon name="search" size={13} />
        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="过滤变更文件…"
          aria-label="过滤变更文件"
        />
      </div>

      <div className="side-scroll">
        <section className="side-section">
          <div className="side-title">
            工作副本 <span className="count">{1 + wc.externals.length}</span>
          </div>
          <button className="side-row is-on" title={wc.wcRoot}>
            <Icon name="folder" />
            <span className="nm">{baseName(wc.wcRoot)}</span>
            <span className="rv">r{wc.revision}</span>
          </button>
          {wc.externals.map((dir) => (
            <div className="side-row" key={dir} style={{ paddingLeft: 22 }} title={dir}>
              <Icon name="folder" />
              <span className="nm">{dir}</span>
              <span className="rv">外链</span>
            </div>
          ))}
        </section>

        <section className="side-section">
          <div className="side-title">仓库</div>
          <div className="side-row url" title={wc.url}>
            <Icon name="cloud" />
            <span className="nm">{wc.url.replace(/^[a-z+]+:\/\//i, '')}</span>
            <button
              className="icon-btn sm"
              title="复制仓库地址"
              data-tip-sub="复制到剪贴板"
              style={{ marginRight: -4 }}
              onClick={copyUrl}
            >
              <Icon name="copy" size={12} />
            </button>
          </div>
          <div className="side-hint">
            {serverRevision !== null ? `服务器 r${serverRevision}` : '服务器版本未检查'}
            {lastUpdatedAt ? ` · 上次更新 ${relTime(lastUpdatedAt)}` : ''}
          </div>
        </section>

        <section className="side-section">
          <div className="side-title">当前目录</div>
          <div className="side-hint" style={{ paddingLeft: 8, fontFamily: 'var(--mono)' }}>
            {wc.branchDir ? `/${wc.branchDir}` : '/'}
            {wc.mixed ? ' · 混合修订' : ''}
          </div>
        </section>
      </div>

      <div className="side-note">
        <Icon name="info" size={13} />
        <span>SVN 没有分支对象：所谓分支、标签都是目录的复制。这里只展示当前工作副本，不提供切换。</span>
      </div>
    </aside>
  );
}
