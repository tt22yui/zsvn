import { useMemo } from 'react';
import { useApp } from '@/store';
import { fileKind, statusLabel, statusTone } from '@/lib/format';
import type { SvnChange } from '@/lib/types';
import { Icon } from './Icons';

function FileIcon({ path }: { path: string }) {
  return <Icon name="file" className={`fi ${fileKind(path)}`} />;
}

function FileRow({
  change,
  inStage,
  selected,
  onToggle,
  onSelect,
}: {
  change: SvnChange;
  inStage: boolean;
  selected: boolean;
  onToggle: () => void;
  onSelect: () => void;
}) {
  const locked = change.status === 'C' || change.status === '!' || change.treeConflicted;
  const slash = change.path.lastIndexOf('/');
  const dir = slash >= 0 ? change.path.slice(0, slash + 1) : '';
  const name = slash >= 0 ? change.path.slice(slash + 1) : change.path;
  const note =
    statusLabel(change.status) || (change.outOfDate ? '服务器有新版本' : '');

  return (
    <div
      className={`file-row ${selected ? 'is-sel' : ''}`}
      onClick={onSelect}
      title={change.path}
    >
      <button
        className={`sel-dot ${inStage ? 'is-in' : ''}`}
        disabled={locked}
        title={
          locked
            ? change.status === 'C'
              ? '先解决冲突'
              : '缺失的文件需要先在命令行处理'
            : inStage
              ? '移出提交'
              : '纳入提交'
        }
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
      />
      <span className={`st ${statusTone(change.status)}`}>{change.status}</span>
      <FileIcon path={change.path} />
      <span className="fp">
        <span className="dir">{dir}</span>
        <b>{name}</b>
      </span>
      {change.lock ? (
        <span
          className="row-lock"
          title={`被 ${change.lock.owner || '他人'} 锁定${change.lock.comment ? `：${change.lock.comment}` : ''}`}
        >
          <Icon name="lock" size={12} />
        </span>
      ) : null}
      <span className="row-stat">{note}</span>
    </div>
  );
}

export function ChangeList() {
  const wc = useApp((state) => state.wc);
  const status = useApp((state) => state.status);
  const stage = useApp((state) => state.stage);
  const filter = useApp((state) => state.filter);
  const selectedFile = useApp((state) => state.selectedFile);
  const toggleStage = useApp((state) => state.toggleStage);
  const stageAll = useApp((state) => state.stageAll);
  const unstageAll = useApp((state) => state.unstageAll);
  const selectFile = useApp((state) => state.selectFile);
  const openModal = useApp((state) => state.openModal);
  const serverRevision = useApp((state) => state.serverRevision);

  const changes = useMemo(() => {
    const all = (status?.changes ?? []).filter((change) => !change.isDir);
    if (!filter.trim()) return all;
    const needle = filter.trim().toLowerCase();
    return all.filter((change) => change.path.toLowerCase().includes(needle));
  }, [status, filter]);

  if (!wc) return null;

  const unstaged = changes.filter((change) => !stage.includes(change.path));
  const staged = changes.filter((change) => stage.includes(change.path));
  const conflicts = changes.filter(
    (change) => change.status === 'C' || change.treeConflicted,
  );
  const incoming = serverRevision !== null && serverRevision > wc.revision;

  return (
    <div className="changes-view">
      <div className="panel-head">
        <h2>变更</h2>
        <span className="head-count">{changes.length}</span>
      </div>

      {conflicts.length > 0 || incoming ? (
        <div className="notices">
          {conflicts.length > 0 ? (
            <div className="notice conflict">
              <Icon name="warn" />
              <span>
                <b>{conflicts.length} 个冲突待解决</b>
              </span>
              <span className="path">{conflicts[0]?.path}</span>
              <button className="link" onClick={() => openModal('conflict')}>
                去解决
              </button>
            </div>
          ) : null}
          {incoming ? (
            <div className="notice update">
              <Icon name="down" />
              <span>
                <b>服务器有 {serverRevision! - wc.revision} 个新修订</b>
              </span>
              <span className="path">
                {serverRevision === wc.revision + 1
                  ? `r${serverRevision}`
                  : `r${wc.revision + 1} → r${serverRevision}`}
              </span>
              <button className="link" onClick={() => openModal('update')}>
                预览更新
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="chg-pane" data-pane="unstaged">
        <div className="pane-head">
          <b>未纳入提交</b>
          <span className="pill">{unstaged.length}</span>
          <span className="pane-hint">svn status 的全部未忽略项</span>
          <button className="link small" onClick={stageAll}>
            全部纳入
          </button>
        </div>
        <div className="rows">
          {unstaged.map((change) => (
            <FileRow
              key={change.path}
              change={change}
              inStage={false}
              selected={selectedFile === change.path}
              onToggle={() => toggleStage(change.path)}
              onSelect={() => void selectFile(change.path)}
            />
          ))}
          {unstaged.length === 0 ? (
            <div className="empty-hint">
              <Icon name="check" size={16} />
              <b>没有未纳入的文件</b>
              <span>刷新后仍然为空，说明工作副本是干净的。</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="chg-pane is-staged" data-pane="staged">
        <div className="pane-head">
          <b>待提交</b>
          <span className="pill">{staged.length}</span>
          <span className="pane-hint">只有这里列出的文件会提交</span>
          {staged.length > 0 ? (
            <button className="link small" onClick={unstageAll}>
              全部移出
            </button>
          ) : null}
        </div>
        <div className="rows">
          {staged.map((change) => (
            <FileRow
              key={change.path}
              change={change}
              inStage
              selected={selectedFile === change.path}
              onToggle={() => toggleStage(change.path)}
              onSelect={() => void selectFile(change.path)}
            />
          ))}
          {staged.length === 0 ? (
            <div className="empty-hint">
              <Icon name="plus" size={16} />
              <b>还没有待提交的文件</b>
              <span>勾选上面的文件，它们才会进入本次提交。</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="panel-foot">
        <span>
          未版本化 <b>{status?.unversionedCount ?? 0}</b>
        </span>
        <span>
          外链 <b>{wc.externals.length}</b>
        </span>
        <span className="right">
          {wc.mixed ? '混合修订' : '工作副本'} {wc.versionRaw || '—'}
        </span>
      </div>
    </div>
  );
}
