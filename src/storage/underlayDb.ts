// ============================================================
// 下敷きの画像の端末内保存（IndexedDB）。外部には送らない・バックアップにも入れない。
// 作品の保存場所（manga-name-tool）の形を変えないように、別の保存場所に分けている。
// 画像は Blob ではなく ArrayBuffer で保存する（iPhone の Safari では、保存した Blob があとで読めなくなることがある）。
// ============================================================
import { openDB, type IDBPDatabase } from 'idb';
import { newId } from '../core/ids';
import type { UnderlaySettings } from '../core/underlay';

export interface UnderlayImage {
  data: ArrayBuffer;
  type: string;
  width: number;
  height: number;
}

/** 1ページに何枚でも置ける。key は「作品/ページ/番号」（番号なしは、1枚だけだったころのもの） */
interface Owner {
  key: string;
  projectId: string;
  pageId: string;
}
type ImageRecord = Owner & UnderlayImage & { savedAt: number };
type SettingsRecord = Owner & UnderlaySettings & { order?: number };

export interface StoredUnderlay {
  id: string;
  image: UnderlayImage;
  settings: UnderlaySettings;
}

let dbp: Promise<IDBPDatabase> | null = null;
export function underlayDb() {
  if (!dbp) {
    dbp = openDB('manga-name-tool-underlay', 1, {
      upgrade(d) {
        d.createObjectStore('images', { keyPath: 'key' });
        d.createObjectStore('settings', { keyPath: 'key' });
      },
    });
    dbp.catch(() => { dbp = null; }); // 開けなかったら、次にもう一度試す
  }
  return dbp;
}

/** そのページの下敷き（入れた順） */
export async function loadUnderlays(projectId: string, pageId: string): Promise<StoredUnderlay[]> {
  const d = await underlayDb();
  // 「別の作品として読み込む」とページのIDが同じになるので、作品のIDも見る
  const mine = ((await d.getAll('settings')) as SettingsRecord[])
    .filter((r) => r.projectId === projectId && r.pageId === pageId)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const out: StoredUnderlay[] = [];
  for (const r of mine) {
    const image = (await d.get('images', r.key)) as ImageRecord | undefined;
    if (image) out.push({ id: r.key, image, settings: { crop: r.crop, rect: r.rect, opacity: r.opacity, hidden: r.hidden } });
  }
  return out;
}

export function newUnderlayId(projectId: string, pageId: string) {
  return `${projectId}/${pageId}/${newId('udl')}`;
}

/** 入れる・差し替える。差し替えでは並び順を変えない */
export async function saveUnderlay(projectId: string, pageId: string, u: StoredUnderlay) {
  const o: Owner = { key: u.id, projectId, pageId };
  const tx = (await underlayDb()).transaction(['images', 'settings'], 'readwrite');
  const old = (await tx.objectStore('settings').get(u.id)) as SettingsRecord | undefined;
  await Promise.all([
    tx.objectStore('images').put({ ...u.image, ...o, savedAt: Date.now() } satisfies ImageRecord),
    tx.objectStore('settings').put({ ...u.settings, ...o, order: old ? old.order : Date.now() } satisfies SettingsRecord),
    tx.done,
  ]);
}

/** 濃さ・位置などの保存。もう消した下敷きは作り直さない */
export async function saveUnderlaySettings(changes: Map<string, UnderlaySettings>) {
  const tx = (await underlayDb()).transaction('settings', 'readwrite');
  for (const [key, settings] of changes) {
    const old = (await tx.store.get(key)) as SettingsRecord | undefined;
    if (old) await tx.store.put({ ...old, ...settings } satisfies SettingsRecord);
  }
  await tx.done;
}

async function removeKeys(keys: string[]) {
  if (!keys.length) return;
  const tx = (await underlayDb()).transaction(['images', 'settings'], 'readwrite');
  await Promise.all([...keys.flatMap((k) => [tx.objectStore('images').delete(k), tx.objectStore('settings').delete(k)]), tx.done]);
}

export async function removeUnderlay(id: string) {
  await removeKeys([id]);
}

/** 作品を消したとき：その作品の下敷きも消す */
export async function removeUnderlaysOf(projectId: string) {
  const all = (await (await underlayDb()).getAll('settings')) as SettingsRecord[];
  await removeKeys(all.filter((r) => r.projectId === projectId).map((r) => r.key));
}

/**
 * もう無い作品・ページの下敷きを片づける（容量をためないため）。
 * ページの削除は取り消せるので、その場では消さず、ここでまとめて消す。
 * 入れてから1日たたないものは、作品の保存が間に合っていないだけかもしれないので残す。
 */
export async function cleanUnderlays(projects: { id: string; pageOrder: string[] }[], cloud = false, now = Date.now()) {
  const known = new Set(projects.map((p) => p.id));
  const alive = new Set(projects.flatMap((p) => p.pageOrder.map((g) => `${p.id}/${g}`)));
  const d = await underlayDb();
  const dead: string[] = [];
  for (const { key, projectId, pageId } of (await d.getAll('settings')) as SettingsRecord[]) {
    if (alive.has(`${projectId}/${pageId}`)) continue;
    if (cloud && !known.has(projectId)) continue; // 作品がまだ届いていないだけかもしれない（作品を消したときに一緒に消す）
    const rec = (await d.get('images', key)) as ImageRecord | undefined;
    if (!rec || now - rec.savedAt > 24 * 60 * 60 * 1000) dead.push(key);
  }
  await removeKeys(dead);
}
