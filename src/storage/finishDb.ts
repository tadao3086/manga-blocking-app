// ============================================================
// 完成ページの仕上げ直し（1.40.0）の端末内保存（IndexedDB）。外部には送らない・バックアップにも入れない。
// 作品の保存場所（manga-name-tool）の形を変えないように、別の保存場所に分けている。
// 画像は Blob ではなく ArrayBuffer で保存する（iPhone の Safari では、保存した Blob があとで読めなくなることがある）。
// pages（範囲やコマの位置などの軽いデータ）と images（画像の中身）を分け、コマを動かすたびに大きな画像を書き直さないようにする。
// ============================================================
import { openDB, type IDBPDatabase } from 'idb';
import { imageIdsOf, type FinishPage } from '../core/finish';

export interface FinishImageData {
  id: string;
  data: ArrayBuffer;
  type: string;
  width: number;
  height: number;
  savedAt: number;
}

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  if (!dbp) {
    dbp = openDB('manga-name-tool-finish', 1, {
      upgrade(d) {
        d.createObjectStore('pages', { keyPath: 'id' });
        d.createObjectStore('images', { keyPath: 'id' });
      },
    });
    dbp.catch(() => { dbp = null; }); // 開けなかったら、次にもう一度試す
  }
  return dbp;
}

/** その作品の仕上げページ（作った順） */
export async function listFinishPages(projectId: string): Promise<FinishPage[]> {
  const all = (await (await db()).getAll('pages')) as FinishPage[];
  return all.filter((p) => p.projectId === projectId).sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveFinishPage(p: FinishPage) {
  await (await db()).put('pages', p);
}

export async function saveFinishImage(img: FinishImageData) {
  await (await db()).put('images', img);
}

export async function loadFinishImage(id: string): Promise<FinishImageData | undefined> {
  return (await (await db()).get('images', id)) as FinishImageData | undefined;
}

export async function removeFinishImages(ids: string[]) {
  if (!ids.length) return;
  const tx = (await db()).transaction('images', 'readwrite');
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

/** 仕上げページを消す（使っていた画像も消す） */
export async function removeFinishPage(p: FinishPage) {
  const ids = imageIdsOf(p);
  const tx = (await db()).transaction(['pages', 'images'], 'readwrite');
  await Promise.all([tx.objectStore('pages').delete(p.id), ...ids.map((id) => tx.objectStore('images').delete(id)), tx.done]);
}

/**
 * 消した作品の仕上げページと、どこからも使われていない画像を片づける（容量をためないため）。
 * 入れてから1日たたない画像は、保存が間に合っていないだけかもしれないので残す。
 */
export async function cleanFinish(projectIds: string[], now = Date.now()) {
  const alive = new Set(projectIds);
  const d = await db();
  const pages = (await d.getAll('pages')) as FinishPage[];
  for (const p of pages) if (!alive.has(p.projectId)) await removeFinishPage(p);
  const used = new Set(
    pages.filter((p) => alive.has(p.projectId)).flatMap(imageIdsOf),
  );
  const imgs = (await d.getAll('images')) as FinishImageData[];
  await removeFinishImages(imgs.filter((i) => !used.has(i.id) && now - i.savedAt > 24 * 60 * 60 * 1000).map((i) => i.id));
}
