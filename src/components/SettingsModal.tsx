import { useEffect, useState } from 'react';
import { useApp } from '@/store';
import { ipc } from '@/lib/ipc';
import { useWindowFrame } from '@/hooks/useWindowFrame';
import type { Theme } from '@/lib/types';
import { Icon } from './Icons';
import { Modal } from './Modal';

const THEME_OPTIONS: Array<{ value: Theme; label: string; hint: string; mini: string }> = [
  { value: 'dark', label: '暗色', hint: '默认', mini: 'mini-dark' },
  { value: 'light', label: '石墨', hint: '浅色', mini: 'mini-light' },
  { value: 'warm', label: '暖沙', hint: '低蓝光', mini: 'mini-warm' },
];

/** 与后端 `diagnostics.flag` 双写：这里只负责界面状态，后端负责"下次启动也生效"。 */
const DIAG_KEY = 'zsvn.diagnostics';

export function SettingsModal() {
  const theme = useApp((state) => state.theme);
  const setTheme = useApp((state) => state.setTheme);
  const closeModal = useApp((state) => state.closeModal);
  const pushToast = useApp((state) => state.pushToast);
  const probe = useApp((state) => state.probe);
  const wc = useApp((state) => state.wc);
  const frame = useWindowFrame();
  const dpr = window.devicePixelRatio;
  const [diagnostics, setDiagnostics] = useState<boolean>(
    () => localStorage.getItem(DIAG_KEY) === '1',
  );

  // 挂载时先问后端真实状态：`--enable-log` / `ZSVN_ENABLE_LOG=1` 打开时，
  // localStorage 里是不会有的，只看本地会显示成「关闭」，和实际相反。
  useEffect(() => {
    let alive = true;
    void ipc
      .diagnosticsEnabled()
      .then((running) => {
        if (!alive) return;
        setDiagnostics(running);
        localStorage.setItem(DIAG_KEY, running ? '1' : '0');
      })
      .catch(() => undefined); // IPC 失败就沿用 localStorage 的旧值
    return () => {
      alive = false;
    };
  }, []);

  const toggleDiagnostics = async (): Promise<void> => {
    const wanted = !diagnostics;
    try {
      const applied = await ipc.setDiagnostics(wanted);
      localStorage.setItem(DIAG_KEY, applied ? '1' : '0');
      setDiagnostics(applied);
      pushToast({
        kind: applied ? 'ok' : 'warn',
        text: applied ? '诊断日志已开启，下次启动继续记录' : '诊断日志已关闭',
      });
    } catch {
      pushToast({ kind: 'warn', text: '无法切换诊断日志' });
    }
  };

  return (
    <Modal
      title="设置"
      subtitle="外观与本机 svn。所有数据只存在本机，不上传。"
      onClose={closeModal}
      wide
      footer={
        <>
          <span className="foot-note">
            <Icon name="info" size={12} />
            Apache-2.0 · 无遥测 · 无账号
          </span>
          <button className="btn is-primary" onClick={closeModal}>
            完成
          </button>
        </>
      }
    >
      <h4 className="set-h">主题</h4>
      <p className="sub">三套主题共用同一组令牌，切换只换变量。</p>
      <div className="theme-cards">
        {THEME_OPTIONS.map((option) => (
          <button
            key={option.value}
            className={`theme-card ${theme === option.value ? 'is-on' : ''}`}
            onClick={() => setTheme(option.value)}
          >
            <span className={`mini ${option.mini}`}>
              <i className="ms" />
              <span className="mm">
                <span />
                <span />
                <span />
              </span>
            </span>
            <span className="tn">
              <b>{option.label}</b>
              <span>{option.hint}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="set-row">
        <div>
          <div className="t">svn 命令行</div>
          <div className="d">
            {probe?.found ? `已找到 · ${probe.version}` : '未找到，请安装 TortoiseSVN 并勾选命令行工具'}
          </div>
        </div>
        <span className={`chip-soft ${probe?.found ? '' : 'is-warn'}`}>
          {probe?.found ? '可用' : '缺失'}
        </span>
      </div>

      <div className="set-row">
        <div>
          <div className="t">当前工作副本</div>
          <div className="d mono">{wc?.wcRoot ?? '未打开'}</div>
        </div>
        <span className="chip-soft">r{wc?.revision ?? '—'}</span>
      </div>

      <div className="set-row">
        <div>
          <div className="t">窗口与缩放（诊断）</div>
          <div className="d">
            {frame.innerWidth} × {frame.innerHeight} 逻辑像素 · 缩放 {Math.round(frame.scaleFactor * 100)}% · DPR {dpr}
            {frame.maximized ? ' · 最大化/贴边（直角）' : ''}
          </div>
        </div>
      </div>

      <div className="set-row">
        <div>
          <div className="t">诊断日志</div>
          <div className="d">
            {diagnostics
              ? '正在记录：只写失败路径，7 天 / 10MB 自动清理'
              : '默认关闭：不创建日志目录、不写应用日志（WebView2 缓存在系统目录，与本开关无关）'}
          </div>
        </div>
        <button
          className={`btn sm ${diagnostics ? '' : 'is-primary'}`}
          onClick={() => void toggleDiagnostics()}
        >
          {diagnostics ? '关闭' : '开启'}
        </button>
      </div>

      <div className="set-row">
        <div>
          <div className="t">版本</div>
          <div className="d">zsvn v{__APP_VERSION__} · Apache License 2.0</div>
        </div>
      </div>

      <div className="set-row">
        <div>
          <div className="t">隐私</div>
          <div className="d">
            不做遥测、不上传日志、不保存密码。认证交给 svn 自己的凭据缓存。
          </div>
        </div>
      </div>
    </Modal>
  );
}
