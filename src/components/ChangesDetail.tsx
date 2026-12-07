import { statusTone } from '@/lib/format';
import { useApp } from '@/store';
import { Icon } from './Icons';
import { DiffBody } from './DiffBody';

function useStagedCount(): number {
  const status = useApp((state) => state.status);
  const stage = useApp((state) => state.stage);
  return (status?.changes ?? []).filter(
    (change) => !change.isDir && stage.includes(change.path),
  ).length;
}

export function ChangesDetail() {
  const wc = useApp((state) => state.wc);
  const status = useApp((state) => state.status);
  const commitMsg = useApp((state) => state.commitMsg);
  const setMessage = useApp((state) => state.setMessage);
  const commit = useApp((state) => state.commit);
  const busy = useApp((state) => state.busy);
  const selectedFile = useApp((state) => state.selectedFile);
  const diff = useApp((state) => state.diff);
  const diffLoading = useApp((state) => state.diffLoading);
  const openModal = useApp((state) => state.openModal);
  const openDiff = useApp((state) => state.openDiff);
  const serverRevision = useApp((state) => state.serverRevision);
  const stagedCount = useStagedCount();

  const change = status?.changes.find((item) => item.path === selectedFile) ?? null;
  const conflicts = (status?.changes ?? []).filter(
    (item) => item.status === 'C' || item.treeConflicted,
  ).length;
  const outOfDate = Boolean(wc && serverRevision !== null && serverRevision > wc.revision);
  const canCommit = Boolean(wc && stagedCount > 0 && commitMsg.trim() && !busy);

  if (!wc) return null;

  return (
    <div className="changes-detail">
      <div className="commit-card">
        <div className="cc-head">
          <b>提交</b>
          <span className="hint">Ctrl + Enter 提交</span>
        </div>

        <div className="cc-msg">
          <textarea
            value={commitMsg}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                if (canCommit) void commit();
              }
            }}
            placeholder="填写提交信息（必填），例如 fix(order): 分页越界时回退到最后一页"
            spellCheck={false}
          />
        </div>

        <div className="cc-tools">
          <button
            className="chip"
            disabled={!commitMsg}
            onClick={() => setMessage('')}
            title="清空提交信息"
          >
            <Icon name="x" size={11} /> 清空
          </button>
          <span className="cc-count">
            纳入 <b>{stagedCount}</b> 个文件
          </span>
        </div>

        {conflicts > 0 ? (
          <div className="cc-warn">
            <Icon name="warn" size={13} />
            <span>{conflicts} 个冲突文件未纳入提交，解决后才能提交。</span>
            <button className="link" onClick={() => openModal('conflict')}>
              去解决
            </button>
          </div>
        ) : null}
        {outOfDate ? (
          <div className="cc-warn is-warn">
            <Icon name="warn" size={13} />
            <span>
              服务器已到 r{serverRevision}，工作副本还是 r{wc.revision}，提交可能被拒绝。
            </span>
            <button className="link" onClick={() => openModal('update')}>
              先更新
            </button>
          </div>
        ) : null}

        <div className="cc-foot">
          <span className="cc-note">
            <Icon name="info" size={12} />
            <span className="cc-note-text">提交是原子的：要么整批成功，要么全部不生效</span>
          </span>
          <button
            className="btn is-primary"
            disabled={!canCommit}
            onClick={() => void commit()}
            title={
              stagedCount === 0
                ? '先勾选要提交的文件'
                : !commitMsg.trim()
                  ? '先填写提交信息'
                  : '提交已纳入的文件'
            }
          >
            <Icon name="check" />
            提交{stagedCount > 0 ? ` ${stagedCount}` : ''}
          </button>
        </div>
      </div>

      <div className="preview">
        <div className="preview-head">
          <span>预览</span>
          {selectedFile ? (
            <>
              <span className="pv-file" title={selectedFile}>
                {selectedFile}
              </span>
              {change ? (
                <span className={`st ${statusTone(change.status)}`}>{change.status}</span>
              ) : null}
              {diff?.binary ? <span className="chip-soft">二进制</span> : null}
              {diff?.truncated ? <span className="chip-soft">已截断</span> : null}
              <button
                className="icon-btn sm"
                title="在比对窗口中打开"
                onClick={() => void openDiff(selectedFile)}
              >
                <Icon name="switch" />
              </button>
            </>
          ) : (
            <span className="meta">选择左侧文件查看差异</span>
          )}
        </div>

        <div className="diff">
          {diffLoading ? (
            <div className="pv-empty">正在读取差异…</div>
          ) : !selectedFile ? (
            <div className="pv-empty">
              <div className="box">
                <Icon name="file" size={22} />
                <b>还没有选中文件</b>
                <span>点一行文件，这里会显示它相对 BASE 的差异。</span>
              </div>
            </div>
          ) : diff?.binary ? (
            <div className="pv-empty">
              <div className="box">二进制文件，不展示文本差异。</div>
            </div>
          ) : (
            <DiffBody
              unified={diff?.unified ?? ''}
              emptyText="没有文本差异（可能只改了属性，或文件内容与 BASE 一致）。"
            />
          )}
        </div>
      </div>
    </div>
  );
}
