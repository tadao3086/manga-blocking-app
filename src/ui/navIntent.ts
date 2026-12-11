// ============================================================
// 「次の一歩」の帯のボタンで、移動した先の画面に「着いたらこれを開いて」と伝える一回きりの用事。
// 画面は着いたときに consumeIntent で受け取る（同じ画面にいるときはイベントで受け取る）。
// ============================================================
import type { NavAction } from '../core/nextStep';

const EVENT = 'mnt-nav-intent';
let pending: NavAction | null = null;

export function setIntent(a: NavAction) {
  pending = a;
  window.dispatchEvent(new Event(EVENT));
}

/** この画面（ページ・拡大中のコマ）宛ての用事があれば受け取って消す */
export function consumeIntent(pageId: string, focusPanelId: string | null): NavAction | null {
  const a = pending;
  if (!a || a.kind === 'export') return null;
  if (a.pageId !== pageId) return null;
  const wantPanel = a.kind === 'add-figure' ? a.panelId : a.kind === 'fig-char' ? a.panelId : null;
  if ((wantPanel ?? null) !== (focusPanelId ?? null)) return null;
  pending = null;
  return a;
}

export function onIntent(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

// ---- 「このままでOK」で飛ばしたもの（作品ごと、この端末だけに保存。作品データは変えない） ----
const skipKey = (projectId: string) => `mnt-nav-skip-${projectId}`;

export function loadSkips(projectId: string): Set<string> {
  try {
    const raw = localStorage.getItem(skipKey(projectId));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function addSkip(projectId: string, key: string): Set<string> {
  const s = loadSkips(projectId);
  s.add(key);
  try {
    localStorage.setItem(skipKey(projectId), JSON.stringify([...s]));
  } catch {
    /* 保存できない環境では、この画面の間だけ有効 */
  }
  return s;
}

export function clearSkips(projectId: string) {
  try {
    localStorage.removeItem(skipKey(projectId));
  } catch {
    /* なし */
  }
}

// ---- 帯をたたんでいるか（全作品共通） ----
const FOLD = 'mnt-nav-folded';
export function loadFolded(): boolean {
  try {
    return localStorage.getItem(FOLD) === '1';
  } catch {
    return false;
  }
}
export function saveFolded(v: boolean) {
  try {
    localStorage.setItem(FOLD, v ? '1' : '0');
  } catch {
    /* なし */
  }
}
