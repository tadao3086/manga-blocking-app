import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { registerPwa } from './pwa';

// 実際に見えている画面の高さに合わせる（iPhoneのアドレスバー・キーボード対策）
// --vv-top：キーボードが出てページが上にずれたぶん。下から出るシートをキーボードのすぐ上に合わせるのに使う
function syncHeight() {
  const vv = window.visualViewport;
  const h = vv?.height ?? window.innerHeight;
  // アプリを切り替えた直後などに届く、ありえないほど小さい高さは使わない（シートが2行分しか出なくなるため）
  if (h < 200) return;
  const root = document.documentElement.style;
  root.setProperty('--app-h', `${h}px`);
  root.setProperty('--vv-top', `${Math.max(0, vv?.offsetTop ?? 0)}px`);
}
syncHeight();
window.addEventListener('resize', syncHeight);
window.visualViewport?.addEventListener('resize', syncHeight);
window.visualViewport?.addEventListener('scroll', syncHeight);

// iOS Safari のページ全体の拡大（ピンチ）を止める。拡大縮小はキャンバス内で扱う
document.addEventListener('gesturestart', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// ホーム画面に追加・オフライン対応・新しい版の受け取り
registerPwa();
