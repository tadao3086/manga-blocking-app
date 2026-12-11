// ============================================================
// ホーム画面アプリ（PWA）の更新の仕組み
// ・service worker を登録し、新しい版が届いたら「待機中」として知らせる
// ・切り替え（apply）はアプリが安全なときだけ呼ぶ（編集中は呼ばない）
// ・版の窓口 version.json で「サーバーの最新」と「この端末の版」を比べられる
// ============================================================
export const BUILD_ID: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';

export interface PwaState {
  /** 新しい版を受け取り済みで、切り替え待ち */
  updateReady: boolean;
  /** サーバーにある最新の版（分からなければ null） */
  latest: { version: string; build: string } | null;
  /** ホーム画面から開いているか */
  standalone: boolean;
}

let state: PwaState = {
  updateReady: false,
  latest: null,
  standalone:
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true),
};
const listeners = new Set<(s: PwaState) => void>();
let registration: ServiceWorkerRegistration | null = null;

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l(state));
}

export function getPwaState() {
  return state;
}

export function subscribePwa(fn: (s: PwaState) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** サーバーの最新の版を確かめる。違っていれば新しい版を取りに行く */
export async function checkForUpdate(): Promise<PwaState['latest']> {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const latest = (await r.json()) as { version: string; build: string };
    set({ latest });
    if (latest.build !== BUILD_ID) await registration?.update();
    return latest;
  } catch {
    return null; // オフラインなど
  }
}

/** 待機中の新しい版に切り替えて、読み込み直す（beforeReload で保存を済ませてから） */
export async function applyUpdate(beforeReload?: () => Promise<void> | void) {
  await beforeReload?.();
  const waiting = registration?.waiting;
  if (!waiting) {
    location.reload();
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  waiting.postMessage('SKIP_WAITING');
}

export function registerPwa() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || BUILD_ID === 'dev') return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      registration = reg;
      const watch = (w: ServiceWorker | null) => {
        if (!w) return;
        const done = () => {
          // 前の版が動いているときだけ「切り替え待ち」（初めての登録は対象外）
          if (w.state === 'installed' && navigator.serviceWorker.controller) set({ updateReady: true });
        };
        done();
        w.addEventListener('statechange', done);
      };
      if (reg.waiting && navigator.serviceWorker.controller) set({ updateReady: true });
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      void checkForUpdate();
      // アプリに戻ってきたとき（ホーム画面から開き直したときなど）にも確かめる
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void checkForUpdate();
      });
    } catch {
      // 登録できなくても、ふつうのWebページとしては使える
    }
  });
}
