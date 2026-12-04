import { createRoot } from 'react-dom/client';
import { getCurrentWindow } from '@tauri-apps/api/window';
import App from './App';
import './styles.css';

const root = document.getElementById('root');
if (!root) {
  throw new Error('missing #root');
}

createRoot(root).render(<App />);

// 透明窗口先隐藏，等前端画完两帧再 show：首帧前亮出来会闪一下白底。
const showWindow = (): void => {
  void getCurrentWindow().show().catch(() => undefined);
};
requestAnimationFrame(() => {
  requestAnimationFrame(showWindow);
});
// 隐藏窗口里的 rAF 可能被 WebView 节流，兜底再 show 一次（重复调用无害）
window.setTimeout(showWindow, 180);
