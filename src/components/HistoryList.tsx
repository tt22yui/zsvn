import { useMemo } from 'react';
import { relTime } from '@/lib/format';
import { useApp } from '@/store';
import { Icon } from './Icons';

export function HistoryList() {
  const wc = useApp((state) => state.wc);
  const log = useApp((state) => state.log);
  const hasMore = useApp((state) => state.logHasMore);
  const loading = useApp((state) => state.logLoading);
  const query = useApp((state) => state.logQuery);
  const setQuery = useApp((state) => state.setLogQuery);
  const selectedRev = useApp((state) => state.selectedRev);
  const selectRev = useApp((state) => state.selectRev);
  const loadMore = useApp((state) => state.loadMoreLog);
  const serverRevision = useApp((state) => state.serverRevision);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return log;
    return log.filter(
      (revision) =>
        revision.msg.toLowerCase().includes(needle) ||
        revision.author.toLowerCase().includes(needle) ||
        `r${revision.revision}`.includes(needle),
    );
  }, [log, query]);

  if (!wc) return null;
  const total = Math.max(wc.revision, serverRevision ?? 0, log[0]?.revision ?? 0);

  return (
    <div className="history-view">
      <div className="panel-head">
        <h2>历史</h2>
        <span className="head-count">{total}</span>
        <div className="head-right">
          <div className="hist-search">
            <Icon name="search" size={12} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索信息 / 作者 / r1234"
              title="历史搜索"
              data-tip-sub="只在已加载的修订中搜索（svn log 没有 --search）"
              aria-label="搜索修订"
            />
          </div>
        </div>
      </div>

      <div className="hist-head">
        <span>修订</span>
        <span>提交信息</span>
        <span>作者</span>
        <span>时间</span>
      </div>

      <div className="hist-list">
        {filtered.map((revision) => (
          <div
            key={revision.revision}
            className={`hrow ${selectedRev === revision.revision ? 'is-sel' : ''}`}
            onClick={() => void selectRev(revision.revision)}
            title={revision.msg}
          >
            <span className="rev">r{revision.revision}</span>
            <span className="hmsg">{revision.msg.split('\n')[0]}</span>
            <span className="hauthor">{revision.author || '—'}</span>
            <span className="htime">{relTime(revision.ts)}</span>
          </div>
        ))}

        {filtered.length === 0 ? (
          <div className="empty-hint">
            <Icon name={log.length === 0 ? 'clock' : 'search'} size={16} />
            <b>{log.length === 0 ? '还没有读到历史' : '没有匹配的修订'}</b>
            <span>
              {log.length === 0
                ? '检查网络或仓库权限后刷新。'
                : '已加载的修订里没有匹配项，加载更多后再试。'}
            </span>
          </div>
        ) : null}

        {hasMore ? (
          <button className="hist-more" disabled={loading} onClick={() => void loadMore()}>
            <Icon name="chev" size={12} />
            {loading ? '正在加载…' : '加载更早的修订'}
          </button>
        ) : null}
      </div>

      <div className="panel-foot">
        <span>
          共 <b>{total}</b> 个修订
        </span>
        <span>已加载 {log.length} 条</span>
        <span className="right">
          工作副本 r{wc.revision}
          {serverRevision !== null ? ` · 服务器 r${serverRevision}` : ''}
        </span>
      </div>
    </div>
  );
}
