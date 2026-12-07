import { fileKind, fullTime, statusTone, toWcPath } from '@/lib/format';
import { useApp } from '@/store';
import { Icon } from './Icons';

export function RevisionDetail() {
  const wc = useApp((state) => state.wc);
  const selectedRev = useApp((state) => state.selectedRev);
  const detail = useApp((state) => state.detail);
  const openDiff = useApp((state) => state.openDiff);
  const pushToast = useApp((state) => state.pushToast);

  if (!wc) return null;
  if (selectedRev === null) {
    return <div className="rev-empty">从左侧选一个修订看详情。</div>;
  }
  if (!detail) {
    return <div className="rev-empty">正在读取 r{selectedRev}…</div>;
  }

  const revision = detail.revision;
  const files = revision.files.map((file) => ({
    ...file,
    wcPath: toWcPath(file.path, wc.branchDir),
  }));

  const copyRev = (): void => {
    void navigator.clipboard
      .writeText(`r${revision.revision}`)
      .then(() => pushToast({ kind: 'ok', text: `已复制 r${revision.revision}` }))
      .catch(() => pushToast({ kind: 'warn', text: '复制失败' }));
  };

  return (
    <div className="rev-detail">
      <div className="rd-top">
        <span className="rd-rev">
          r{revision.revision}
          <button className="icon-btn sm" title="复制修订号" onClick={copyRev}>
            <Icon name="copy" size={12} />
          </button>
        </span>
      </div>

      <h3 className="rd-msg">{revision.msg.split('\n')[0] || '(无提交信息)'}</h3>

      <div className="rd-meta">
        <Icon name="user" size={12} />
        <b>{revision.author || '—'}</b>
        <span className="sep">·</span>
        <Icon name="clock" size={12} />
        <span>{fullTime(revision.ts)}</span>
        <span className="sep">·</span>
        <span>仓库级修订</span>
      </div>

      <div className="rd-chips">
        <span className="chip-soft">{files.length} 个文件</span>
        {files.some((file) => file.isDir) ? <span className="chip-soft">含目录</span> : null}
      </div>

      {detail.body ? <div className="rd-body allow-select">{detail.body}</div> : null}

      <div className="rd-files">
        <div className="fh">
          <b>变更文件</b>
          <span className="n">{files.length}</span>
          <span className="meta" style={{ marginLeft: 'auto' }}>
            点击文件看该修订的差异
          </span>
        </div>
        <div>
          {files.map((file) => (
            <button
              className="frow"
              key={`${file.path}-${file.status}`}
              onClick={() =>
                file.wcPath
                  ? void openDiff(
                      file.wcPath,
                      revision.revision,
                      `${file.wcPath} @ r${revision.revision}`,
                    )
                  : undefined
              }
              title={file.wcPath || file.path}
            >
              <span className={`st ${statusTone(file.status)}`}>{file.status}</span>
              <Icon name={file.isDir ? 'folder' : 'file'} className={`fi ${fileKind(file.wcPath || file.path)}`} />
              <span className="fp">
                <span className="dir">
                  {file.wcPath.includes('/')
                    ? file.wcPath.slice(0, file.wcPath.lastIndexOf('/') + 1)
                    : ''}
                </span>
                {file.wcPath.includes('/')
                  ? file.wcPath.slice(file.wcPath.lastIndexOf('/') + 1)
                  : file.wcPath || file.path}
              </span>
            </button>
          ))}
          {files.length === 0 ? (
            <div className="empty-hint">这个修订没有可展示的文件（可能只改了属性）。</div>
          ) : null}
        </div>
      </div>

      <div className="rd-hint">
        修订号是仓库级的：这里看到的 r{revision.revision}，是整个仓库的第 {revision.revision} 次提交，
        不是某个目录的计数。
      </div>
    </div>
  );
}
