// MANGA MASTER BASE との連携（使う人だけ）。
// 本人が MANGA MASTER BASE で作った「連携コード」を1回貼ると、その人の MANGA MASTER BASE の受け渡し箱から
// コマ割りの下書き（棒人間で編集できる作品ファイル）を受け取れる。つなぐ先は貼ったコードの住所だけ（ほかの所には送らない）。
// 連携コードはこの端末の中（localStorage）だけに置き、作品のバックアップには入れない。
import type { MmbOrigin, ProjectDoc } from './types';

const KEY = 'mnt-mmb-link';
const ORIGIN_KEY = 'mnt-mmb-origin';

export interface MmbLink {
  base: string; // MANGA MASTER BASE の住所（https://…）
  code: string; // 連携コード（mmbl_…）
  linkedAt: number;
}
export interface MmbBoxItem {
  id: string;
  title: string;
  meta: { kind: string; workId?: string; workTitle?: string; episodeId?: string; episodeNumber?: number; page?: number; pageCount?: number; batch?: string; projectName?: string };
  size: number;
  createdAt: string;
}

/** 貼られた文から、住所と連携コードを取り出す（前後の空白・改行は無視） */
export function parseLinkPaste(text: string): { base: string; code: string } | null {
  const t = text.trim();
  const m = t.match(/^(https:\/\/[a-z0-9.-]+(?::\d{2,5})?|http:\/\/(?:localhost|127\.0\.0\.1):\d{2,5})\/link\/(mmbl_[\w-]{20,100})$/i);
  if (!m) return null;
  return { base: m[1].toLowerCase(), code: m[2] };
}

export function loadLink(): MmbLink | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as MmbLink | null;
    return v && typeof v.base === 'string' && typeof v.code === 'string' ? v : null;
  } catch {
    return null;
  }
}
export function saveLink(l: MmbLink | null) {
  try {
    if (l) localStorage.setItem(KEY, JSON.stringify(l));
    else localStorage.removeItem(KEY);
  } catch {
    /* 保存できない環境では、つながっていない扱い */
  }
}

/** 受け取った作品が、MANGA MASTER BASE のどの作品・話のものか（あとで送り返すときに使う） */
export type { MmbOrigin };
export function loadOrigins(): Record<string, MmbOrigin> {
  try {
    return (JSON.parse(localStorage.getItem(ORIGIN_KEY) ?? '{}') as Record<string, MmbOrigin>) ?? {};
  } catch {
    return {};
  }
}
export function rememberOrigin(projectId: string, o: MmbOrigin) {
  try {
    localStorage.setItem(ORIGIN_KEY, JSON.stringify({ ...loadOrigins(), [projectId]: o }));
  } catch {
    /* 覚えられなくても受け取りは続ける */
  }
}

/** この作品がどの話から来たか（端末の控え → 作品ファイルに入っている印 の順に見る） */
export function originOf(doc: Pick<ProjectDoc, 'id' | 'mmb'>, all: Record<string, MmbOrigin> = loadOrigins()): MmbOrigin | undefined {
  const o = all[doc.id];
  if (o?.episodeId || !doc.mmb) return o;
  const { workId, workTitle, episodeId, episodeNumber } = doc.mmb;
  return { workId, workTitle, episodeId, episodeNumber };
}

export class MmbLinkError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

async function call<T>(l: { base: string; code: string }, path: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${l.base}${path}`, { ...init, headers: { Authorization: `Bearer ${l.code}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) }, credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new MmbLinkError('MANGA MASTER BASE につながりませんでした（電波を確かめてください）。');
  }
  const body = (await r.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (!r.ok || !body || body.ok === false) throw new MmbLinkError(body?.error ?? `うまくいきませんでした（${r.status}）。`, r.status);
  return body;
}

export const mmbHello = (l: { base: string; code: string }) => call<{ name: string; waiting: number; keepDays: number }>(l, '/link/v1/hello');
export const mmbList = (l: MmbLink) => call<{ items: MmbBoxItem[] }>(l, '/link/v1/items').then((r) => r.items);
export const mmbGet = (l: MmbLink, id: string) => call<{ item: MmbBoxItem & { body: string } }>(l, `/link/v1/items/${encodeURIComponent(id)}`).then((r) => r.item);
export const mmbDone = (l: MmbLink, id: string) => call(l, `/link/v1/items/${encodeURIComponent(id)}/done`, { method: 'POST' });

/** MANGA MASTER BASE へ送る（受け渡し箱に入れる。1回に1ページずつ） */
export const mmbSend = (l: MmbLink, item: { title: string; meta: MmbBoxItem['meta']; body: string }) => call<{ id: string }>(l, '/link/v1/items', { method: 'POST', body: JSON.stringify(item) });
