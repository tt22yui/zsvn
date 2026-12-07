import { useEffect } from 'react';
import { useApp } from '@/store';
import { Icon } from './Icons';

export function Toast() {
  const toast = useApp((state) => state.toast);
  const clearToast = useApp((state) => state.clearToast);

  useEffect(() => {
    if (!toast) return;
    if (toast.kind === 'error') return;
    const timer = window.setTimeout(clearToast, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;

  return (
    <div className="toast-host" role="status" data-region="H">
      <div className={`toast is-${toast.kind}`}>
        <Icon name={toast.kind === 'ok' ? 'check' : toast.kind === 'warn' ? 'warn' : 'warn'} size={13} />
        <div className="toast-body">
          <div>{toast.text}</div>
          {toast.detail ? (
            <details>
              <summary>详情</summary>
              <pre className="allow-select">{toast.detail}</pre>
            </details>
          ) : null}
        </div>
        <button className="toast-x" title="关闭" onClick={clearToast}>
          <Icon name="x" size={11} />
        </button>
      </div>
    </div>
  );
}
