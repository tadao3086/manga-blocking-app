// ============================================================
// クラウド保存（1.41.0）：作品を、つないだ本人の MANGA MASTER BASE にも自動で保存し、つないだ端末どうしで同じ中身にする。
// ・MANGA MASTER BASE とつないだ人だけ。つなぎ先は、貼った連携コードの住所だけ（ほかの所には送らない）
// ・ふだんの読み書きは今までどおり端末の中。電波が無くても使え、つながったときに合わせる
// ・ホーム画面のアイコンを消しても、入れ直して連携コードを貼れば戻る
// 進め方は core/cloudSync.ts、端末の中の読み書きは storage/cloudLocal.ts
// ============================================================
import { useSyncExternalStore } from 'react';
import { SCHEMA_VERSION } from '../core/constants';
import { b64ToBytes, bytesToB64 } from '../core/cloudData';
import { checkBlob, CloudFullError, syncOnce, type CloudSide, type Dirty, type RemoteRow } from '../core/cloudSync';
import { splitParts, thisDevice } from '../core/deviceTransfer';
import { loadLink, type MmbLink } from '../core/mmbLink';
import { cloudLocal, cloudMemo, lastTimes, setLastTimes, watchWrites } from '../storage/cloudLocal';

export interface CloudStatus {
  phase: 'off' | 'idle' | 'running' | 'error';
  progress: string;
  error: string | null;
  savedAt: number;
  /** 取り込んだ記録（画面を新しくする合図。n は回数） */
  applied: { n: number; keys: string[] };
  copies: string[];
}
let status: CloudStatus = { phase: 'off', progress: '', error: null, savedAt: 0, applied: { n: 0, keys: [] }, copies: [] };
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
function set(p: Partial<CloudStatus>) {
  status = { ...status, ...p };
  for (const l of listeners) l();
}
export const useCloud = () => useSyncExternalStore(subscribe, () => status);
export const clearCopies = () => set({ copies: [] });

// ---------------- 通信（本人の MANGA MASTER BASE だけ） ----------------
async function request(l: MmbLink, path: string, init: RequestInit = {}): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`${l.base}/link/v1/sync/${path}`, { ...init, headers: { Authorization: `Bearer ${l.code}`, ...(init.headers ?? {}) }, credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new Error('いまは通信できません。つながったら自動で保存します。');
  }
  if (r.ok) return r;
  const b = (await r.json().catch(() => null)) as { error?: string } | null;
  if (r.status === 507) throw new CloudFullError('クラウドの置き場がいっぱいです。');
  if (r.status === 404 && b?.error === 'not found') throw new Error('MANGA MASTER BASE が古い版です。新しい版にすると使えます。');
  throw new Error(b?.error ?? `うまくいきませんでした（${r.status}）。`);
}
async function call<T>(l: MmbLink, path: string, body?: unknown): Promise<T> {
  const r = await request(l, path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const b = (await r.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (!b || b.ok === false) throw new Error(b?.error ?? '返事を読めませんでした。');
  return b;
}
const cloudSide = (l: MmbLink): CloudSide => ({
  changes: (since) => call<{ epoch: string; fmt: number; cursor: number; more: boolean; rows: RemoteRow[] }>(l, `changes?since=${since}`),
  have: async (hashes) => (await call<{ have: string[] }>(l, 'have', { hashes })).have,
  async putBlob(hash, bytes) {
    const parts = splitParts(bytesToB64(bytes));
    for (let i = 0; i < parts.length; i++)
      await request(l, `blob?hash=${hash}&part=${i + 1}&parts=${parts.length}`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: parts[i] });
  },
  async getBlob(hash) {
    let text = '';
    for (let part = 1, parts = 1; part <= parts; part++) {
      const r = await request(l, `blob?hash=${hash}&part=${part}`);
      parts = Number(r.headers.get('X-Parts')) || 1;
      text += await r.text();
    }
    return checkBlob(hash, b64ToBytes(text));
  },
  push: async (epoch, rows) => (await call<{ results: { key: string; rev: number | null }[] }>(l, 'push', { device: thisDevice().name, fmt: SCHEMA_VERSION, epoch, rows })).results,
});
export const cloudInfo = (l: MmbLink) => call<{ works: number; used: number; max: number }>(l, 'info');

// ---------------- 合わせる ----------------
const dirty: Dirty = { all: true, keys: new Set() };
let canPull: () => boolean = () => true;
const label = () => {
  const t = new Date();
  return `${thisDevice().name}の分 ${t.getMonth() + 1}/${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`;
};
const local = cloudLocal(label, () => canPull());

async function once(l: MmbLink) {
  const r = await syncOnce(local, cloudMemo, cloudSide(l), dirty, SCHEMA_VERSION, (progress) => set({ progress }));
  if (r.applied.length) set({ applied: { n: status.applied.n + 1, keys: r.applied } });
  if (r.copies.length) set({ copies: [...status.copies, ...r.copies] });
  const t = await lastTimes();
  if (Date.now() - t.cleanedAt > 86400_000) {
    await call(l, 'clean', {});
    t.cleanedAt = Date.now();
  }
  if (!r.waiting && !r.unsaved) t.savedAt = Date.now();
  await setLastTimes(t);
  waiting = r.waiting;
  if (waiting) schedule(10_000); // 編集やシートが終わったころに、もう一度
  set({ savedAt: t.savedAt, phase: r.unsaved ? 'error' : 'idle', progress: '', error: r.unsaved ? `${r.unsavedReason}（${r.unsaved}件は、まだこの端末の中だけにあります）` : null });
}
let waiting = false;
let running: Promise<void> | null = null;
let again = false;
export function syncNow(): Promise<void> {
  const l = loadLink();
  if (!l) {
    if (status.phase !== 'off') set({ phase: 'off', progress: '', error: null });
    return Promise.resolve();
  }
  if (running) {
    again = true;
    return running;
  }
  const job = async () => {
    set({ phase: 'running', progress: '' });
    try {
      await (navigator.locks ? navigator.locks.request('mnt-sync', () => once(l)) : once(l));
    } catch (e) {
      set({ phase: 'error', progress: '', error: (e as Error).message });
    }
  };
  running = job().finally(() => {
    running = null;
    if (again) {
      again = false;
      schedule(1500);
    }
  });
  return running;
}
/** 止まっていた間の変更も見つけられるよう、全部を見直して合わせる（つないだ直後・「いま合わせる」） */
export function syncAll(): Promise<void> {
  dirty.all = true;
  return syncNow();
}

let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}
/** 編集が終わった・画面を移ったとき。後回しにした変更があれば、すぐ合わせる */
export function syncIfWaiting() {
  if (waiting || dirty.keys.size) schedule(600);
}

let started = false;
export function startCloud(can: () => boolean) {
  canPull = can;
  if (started) return;
  started = true;
  watchWrites((key) => {
    if (key) dirty.keys.add(key);
    else dirty.all = true;
    if (running) again = true;
    else if (loadLink()) schedule(5000);
  });
  void lastTimes().then((t) => set({ savedAt: t.savedAt })).catch(() => undefined);
  void syncNow();
  document.addEventListener('visibilitychange', () => {
    // 閉じられる前に、いまの分を送る／戻ってきたら、ほかの端末の変更を見る
    if (document.visibilityState === 'visible') schedule(300);
    else if (dirty.keys.size) schedule(0);
  });
  window.addEventListener('online', () => schedule(300));
  setInterval(() => document.visibilityState === 'visible' && navigator.onLine && loadLink() && void syncNow(), 45_000);
}
