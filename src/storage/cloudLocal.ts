// クラウド保存：端末の中の作品を読み書きする部分と、「前に合わせたとき」の控え（IndexedDB `manga-name-tool-sync`）
import { openDB, type IDBPDatabase } from 'idb';
import { fpOf } from '../core/cloudData';
import type { BaseRow, LocalSide, MemoSide, Row, WriteOp } from '../core/cloudSync';
import { imageIdsOf, type FinishPage } from '../core/finish';
import { newId } from '../core/ids';
import { loadOrigins, saveOrigins, type MmbOrigin } from '../core/mmbLink';
import type { ProjectDoc } from '../core/types';
import { openProject } from '../state/openProject';
import { isTutorialProject } from '../ui/tutorialState';
import { projectsDb, upgradeProject } from './db';
import { finishDb } from './finishDb';
import { underlayDb } from './underlayDb';

interface Place {
  db: () => Promise<IDBPDatabase>;
  dbName: string;
  table: string;
  image: boolean;
}
const PLACES: Record<string, Place> = {
  projects: { db: projectsDb, dbName: 'manga-name-tool', table: 'projects', image: false },
  finishPages: { db: finishDb, dbName: 'manga-name-tool-finish', table: 'pages', image: false },
  underlaySettings: { db: underlayDb, dbName: 'manga-name-tool-underlay', table: 'settings', image: false },
  underlayImages: { db: underlayDb, dbName: 'manga-name-tool-underlay', table: 'images', image: true },
  finishImages: { db: finishDb, dbName: 'manga-name-tool-finish', table: 'images', image: true },
};
/** origins：MANGA MASTER BASE のどの話の作品か（localStorage）。仕上がりを送り返すときに使う */
const STORES = ['projects', 'origins', 'finishPages', 'underlaySettings', 'underlayImages', 'finishImages'] as const;

const split = (key: string): [string, string] => {
  const i = key.indexOf('/');
  return [key.slice(0, i), key.slice(i + 1)];
};
const clean = (store: string, raw: Row): Row => (store === 'projects' ? (upgradeProject(raw) as unknown as Row) : raw);

/** 合わせない作品（サンプル・チュートリアルの練習中）のID */
async function skipped(): Promise<Set<string>> {
  const all = (await (await projectsDb()).getAll('projects')) as ProjectDoc[];
  return new Set(all.filter((p) => p.isSample || isTutorialProject(p.id)).map((p) => p.id));
}

async function read(key: string): Promise<Row | undefined> {
  const [s, id] = split(key);
  if (s === 'origins') {
    const o = loadOrigins()[id];
    return o && { id, ...o };
  }
  const p = PLACES[s];
  if (s === 'projects' && openProject()?.current.id === id) await openProject()!.flush();
  const raw = (await (await p.db()).get(p.table, id)) as Row | undefined;
  return raw && clean(s, raw);
}

export function cloudLocal(deviceLabel: () => string, canPull: () => boolean): LocalSide {
  return {
    stores: STORES,
    hasImage: (s) => !!PLACES[s]?.image,
    canPull,
    read,

    async each(fn, keys) {
      const skip = await skipped();
      const pages = (await (await finishDb()).getAll('pages')) as FinishPage[];
      const used = new Set(pages.filter((p) => !skip.has(p.projectId)).flatMap(imageIdsOf));
      const ok = (s: string, id: string, r: Row) =>
        s === 'projects' ? !skip.has(id) : s === 'origins' ? !skip.has(id) : s === 'finishImages' ? used.has(id) : !skip.has(r.projectId as string);
      const visit = (s: string, id: string, r: Row) => ok(s, id, r) && fn(`${s}/${id}`, r);
      for (const [id, o] of Object.entries(loadOrigins())) visit('origins', id, { id, ...o });
      if (keys) {
        const want = new Set(keys);
        // 仕上げページで使い始めた画像は、ページが変わったときに一緒に見る
        for (const p of pages) if (keys.has(`finishPages/${p.id}`)) for (const id of imageIdsOf(p)) want.add(`finishImages/${id}`);
        for (const key of want) {
          const [s, id] = split(key);
          const r = s === 'origins' ? undefined : await read(key);
          if (r) visit(s, id, r);
        }
        return;
      }
      if (openProject()) await openProject()!.flush();
      for (const [s, p] of Object.entries(PLACES)) {
        // 1件ずつ見る（画像を全部いっぺんに読むと、iPhone のメモリが足りなくなるため）
        let c = await (await p.db()).transaction(p.table).store.openCursor();
        while (c) {
          visit(s, String(c.key), clean(s, c.value as Row));
          c = await c.continue();
        }
      }
    },

    async write(ops) {
      const wrote = new Set<string>();
      const by = new Map<string, WriteOp[]>();
      for (const o of ops) {
        const s = split(o.key)[0];
        const name = PLACES[s]?.dbName ?? s;
        by.set(name, [...(by.get(name) ?? []), o]);
      }
      for (const [name, list] of [...by].sort(([a], [b]) => Number(b === 'manga-name-tool') - Number(a === 'manga-name-tool'))) {
        if (name === 'origins') {
          const all = loadOrigins();
          for (const o of list) {
            const id = split(o.key)[1];
            if (o.row) {
              const { id: _id, ...rest } = o.row;
              all[id] = rest as MmbOrigin;
            } else delete all[id];
            wrote.add(o.key);
          }
          saveOrigins(all);
          continue;
        }
        const places = list.map((o) => PLACES[split(o.key)[0]]);
        const open = openProject();
        const before = open?.current;
        const tx = (await places[0].db()).transaction([...new Set(places.map((p) => p.table))], 'readwrite');
        tx.done.catch(() => {});
        const done: WriteOp[] = [];
        for (const [i, o] of list.entries()) {
          const [s, id] = split(o.key);
          const mine = s === 'projects' && open?.current.id === id;
          if (mine && !open!.isClean) continue; // 開いて直している作品は、あとで
          const st = tx.objectStore(places[i].table);
          const cur = (await st.get(id)) as Row | undefined;
          if ((cur ? fpOf(clean(s, cur)) : null) !== o.expect) continue;
          if (o.row) await st.put(o.row);
          else await st.delete(id);
          done.push(o);
        }
        await tx.done;
        for (const o of done) {
          const [s, id] = split(o.key);
          if (s === 'projects' && open && before!.id === id) {
            // 書き込んでいる間に画面で直されていたら、取り込めなかったことにして、次の回でまとめ直す
            if (open.current !== before) continue;
            open.replace(o.row as unknown as ProjectDoc | null);
          }
          wrote.add(o.key);
        }
      }
      return wrote;
    },

    async copyOf(key, row) {
      const [s] = split(key);
      if (s === 'projects') {
        const doc = row as unknown as ProjectDoc;
        const id = newId('prj');
        const title = `${doc.name}（${deviceLabel()}）`;
        const rows = [{ key: `projects/${id}`, row: { ...doc, id, name: title } as unknown as Row }];
        const o = loadOrigins()[doc.id];
        if (o) rows.push({ key: `origins/${id}`, row: { id, ...o } });
        return { title, rows };
      }
      if (s === 'finishPages') {
        // 仕上げページは、画像ごと新しい番号にして、同じ作品の別のページとして残す（片方を消しても、もう片方の画像が消えないように）
        const page = structuredClone(row) as unknown as FinishPage;
        const ids = new Map(imageIdsOf(page).map((id) => [id, newId('fim')]));
        page.id = newId('fin');
        page.createdAt = Date.now();
        page.base.id = ids.get(page.base.id)!;
        for (const p of page.pieces) p.image.id = ids.get(p.image.id)!;
        const rows: { key: string; row: Row }[] = [{ key: `finishPages/${page.id}`, row: page as unknown as Row }];
        for (const [old, id] of ids) {
          const img = await read(`finishImages/${old}`);
          if (img) rows.push({ key: `finishImages/${id}`, row: { ...img, id } });
        }
        return { title: '仕上げページ', rows };
      }
      return null; // 下敷きの位置・濃さなどは、先に保存したほうに合わせる
    },
  };
}

/** 記録の書き込みを見張る（どの画面からの書き込みも、保存の対象にするため） */
export function watchWrites(onWrite: (key: string | null) => void) {
  const P = IDBObjectStore.prototype as IDBObjectStore & { mntWatched?: boolean };
  if (P.mntWatched) return;
  P.mntWatched = true;
  const mark = (st: IDBObjectStore, id: unknown) => {
    const s = Object.entries(PLACES).find(([, p]) => p.dbName === st.transaction.db.name && p.table === st.name)?.[0];
    if (s) onWrite(typeof id === 'string' ? `${s}/${id}` : null);
  };
  const { put } = P;
  const del = P.delete;
  P.put = function (v, k) {
    mark(this, (v as Row)?.[this.keyPath as string]);
    return k === undefined ? put.call(this, v) : put.call(this, v, k);
  };
  P.delete = function (k) {
    mark(this, k);
    return del.call(this, k);
  };
}

// ---------------- 前に合わせたときの控え ----------------
let memoP: Promise<IDBPDatabase> | null = null;
function memoDb() {
  memoP ??= openDB('manga-name-tool-sync', 1, {
    upgrade(d) {
      d.createObjectStore('base', { keyPath: 'key' });
      d.createObjectStore('state', { keyPath: 'k' });
    },
  });
  memoP.catch(() => { memoP = null; });
  return memoP;
}
const MARK = '__sync';

export const cloudMemo: MemoSide = {
  base: async (key) => (await (await memoDb()).get('base', key)) as BaseRow | undefined,
  baseKeys: async () => (await (await memoDb()).getAllKeys('base')) as string[],
  async setBase(rows, removed) {
    const tx = (await memoDb()).transaction('base', 'readwrite');
    await Promise.all([...rows.map((r) => tx.store.put(r)), ...removed.map((k) => tx.store.delete(k)), tx.done]);
  },
  clear: async () => (await memoDb()).clear('base'),
  /**
   * 作品の保存場所が作り直されていたら（iPhone の自動整理など）、控えも捨てて受け取り直す。
   * これをしないと「この端末で全部消した」と間違えて、クラウドの作品まで消してしまう
   */
  async state() {
    const m = await memoDb();
    const p = await projectsDb();
    const s = (await m.get('state', 's')) as { cursor: number; epoch: string; mark: string } | undefined;
    const mark = ((await p.get('meta', MARK)) as { mark?: string } | undefined)?.mark;
    if (s && mark && s.mark === mark) return { cursor: s.cursor, epoch: s.epoch };
    await m.clear('base');
    const next = newId('mark');
    await p.put('meta', { projectId: MARK, lastExportAt: null, mark: next });
    await m.put('state', { k: 's', cursor: 0, epoch: '', mark: next });
    return { cursor: 0, epoch: '' };
  },
  async setState(s) {
    const m = await memoDb();
    const old = (await m.get('state', 's')) as { mark: string };
    await m.put('state', { ...old, ...s, k: 's' });
  },
};
export async function lastTimes(): Promise<{ savedAt: number; cleanedAt: number }> {
  const t = (await (await memoDb()).get('state', 't')) as { savedAt?: number; cleanedAt?: number } | undefined;
  return { savedAt: t?.savedAt ?? 0, cleanedAt: t?.cleanedAt ?? 0 };
}
export async function setLastTimes(t: { savedAt: number; cleanedAt: number }) {
  await (await memoDb()).put('state', { k: 't', ...t });
}
