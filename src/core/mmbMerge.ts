// ============================================================
// MANGA MASTER BASE から届いた「コマ割りの下書き」を、同じ話の作品に足す（1.42.0〜）
// ・同じ話かどうかは、送り元の話のID（episodeId）で見分ける
// ・ページは話の中の番号（page.no）の順に入れる
// ・同じページがもうあるときは、ここでは決めない（conflictsOf で知らせ、画面で「置きかえる」「別に残す」を選んでもらう）
// 画面にも保存場所にも依存しない（渡された作品は書きかえず、新しい作品を返す）。
// ============================================================
import { newId } from './ids';
import { nextLabel } from './ops';
import { freezePageNos, pageNos, sortByPageNo } from './pageNo';
import type { MmbOrigin, ProjectDoc } from './types';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const COLLS = ['panels', 'figures', 'bubbles', 'parts'] as const;

/**
 * 読み込んだファイルが、MANGA MASTER BASE の話の下書きなら、どの話かを返す。
 * このアプリのバックアップ（from が無い）は、今までの「上書き／別の作品」の道へ行くので null
 */
export function draftOriginOf(raw: unknown, doc: ProjectDoc): MmbOrigin | null {
  if ((raw as { from?: unknown } | null)?.from !== 'manga-master-base' || typeof doc.mmb?.episodeId !== 'string' || !doc.mmb.episodeId) return null;
  const { workId, workTitle, episodeId, episodeNumber } = doc.mmb;
  return { workId, workTitle, episodeId, episodeNumber };
}

/** どのページも話の中の番号を持っているか（前の版の MANGA MASTER BASE の下書きは持っていない＝番号が詰まっているかもしれない） */
export const isNumbered = (doc: ProjectDoc) => doc.pageOrder.every((id) => typeof doc.pages[id].no === 'number');

/** 同じ話の作品（「別の案」として分けたものは除く。新しい順） */
export function sameEpisode(docs: ProjectDoc[], episodeId: string, origin: (d: ProjectDoc) => MmbOrigin | undefined): ProjectDoc[] {
  return docs.filter((d) => !d.mmb?.alt && !d.isSample && origin(d)?.episodeId === episodeId).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 両方にあるページ番号 */
export function conflictsOf(base: ProjectDoc, inc: ProjectDoc): number[] {
  const have = new Set(pageNos(base));
  return pageNos(inc).filter((n) => have.has(n));
}

/** 指定した番号のページだけの作品にする（そのページに無い部品も落とす。キャラは残す） */
export function onlyPages(doc: ProjectDoc, nos: number[]): ProjectDoc {
  const d = copy(doc);
  freezePageNos(d);
  const keep = new Set(d.pageOrder.filter((id) => nos.includes(d.pages[id].no!)));
  d.pageOrder = d.pageOrder.filter((id) => keep.has(id));
  d.pages = Object.fromEntries(Object.entries(d.pages).filter(([id]) => keep.has(id)));
  for (const c of COLLS) (d as unknown as Record<string, unknown>)[c] = Object.fromEntries(Object.entries(d[c]).filter(([, v]) => keep.has(v.pageId)));
  return d;
}

/** 「別の案」として分けて残す作品（新しいID。あとから届くページは、こちらには足さない） */
export function altProject(inc: ProjectDoc, nos: number[], origin: MmbOrigin, baseName: string): ProjectDoc {
  const d = onlyPages(inc, nos);
  d.id = newId('prj');
  d.name = `${baseName}（${nos.map((n) => `P${n}`).join('・')} 別の案）`;
  d.mmb = { ...origin, alt: true };
  return d;
}

function removePageContent(d: ProjectDoc, pageId: string) {
  for (const c of COLLS) for (const [id, v] of Object.entries(d[c])) if (v.pageId === pageId) delete d[c][id];
}

/** 部品のIDを新しいものに替える（同じファイルを2回読んでも、中身がまざらないように） */
function remap<T>(v: T, ids: Map<string, string>): T {
  if (typeof v === 'string') return (ids.get(v) ?? v) as T;
  if (Array.isArray(v)) return v.map((x) => remap(x, ids)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [ids.get(k) ?? k, remap(x, ids)])) as T;
  return v;
}

export interface MergeResult {
  doc: ProjectDoc;
  added: number[];
  replaced: number[];
}

/**
 * base に inc のページを足す。同じ番号のページは、replace に入っている番号だけ置きかえ、ほかは入れない（base のページを守る）。
 * キャラは名前で同じ人とみなす。base の記号（A・B…）と見た目の目印は変えない（空なら埋める）
 */
export function mergePages(base: ProjectDoc, inc: ProjectDoc, origin: MmbOrigin, replace: number[] = []): MergeResult {
  const d = copy(base);
  const src = copy(inc);
  freezePageNos(d);
  freezePageNos(src);
  const at = new Map(d.pageOrder.map((id) => [d.pages[id].no!, id]));
  const added: number[] = [];
  const replaced: number[] = [];
  const ids = new Map<string, string>();
  const take: string[] = [];
  for (const id of src.pageOrder) {
    const n = src.pages[id].no!;
    const old = at.get(n);
    if (old && !replace.includes(n)) continue;
    take.push(id);
    (old ? replaced : added).push(n);
    ids.set(id, old ?? newId('pg')); // 置きかえるページはIDを残す（下敷きの画像などがそのまま付く）
    if (old) removePageContent(d, old);
  }
  const taken = new Set(take);
  for (const c of COLLS) for (const [id, v] of Object.entries(src[c])) if (taken.has(v.pageId)) ids.set(id, newId(id.split('_')[0] || 'el'));

  // キャラ：足すページに出てくる人だけを合わせる
  const used = JSON.stringify(COLLS.map((c) => Object.values(src[c]).filter((v) => taken.has(v.pageId))));
  const claimed = new Set<string>();
  for (const ch of src.characters) {
    const same = d.characters.find((x) => !claimed.has(x.id) && x.name.trim() !== '' && x.name.trim() === ch.name.trim());
    if (same) {
      claimed.add(same.id);
      ids.set(ch.id, same.id);
      if (!same.look && ch.look) same.look = ch.look;
      continue;
    }
    if (!used.includes(JSON.stringify(ch.id))) continue;
    const id = newId('chr');
    ids.set(ch.id, id);
    const label = d.characters.some((x) => x.label === ch.label) ? nextLabel(d) : ch.label;
    claimed.add(id);
    d.characters.push({ ...ch, id, label });
  }

  for (const id of take) {
    const page = remap(src.pages[id], ids);
    d.pages[page.id] = page;
    if (!d.pageOrder.includes(page.id)) d.pageOrder.push(page.id);
  }
  for (const c of COLLS)
    for (const v of Object.values(src[c])) {
      if (!taken.has(v.pageId)) continue;
      const el = remap(v, ids) as { id: string };
      (d[c] as Record<string, unknown>)[el.id] = el;
    }
  sortByPageNo(d);
  d.mmb = { ...origin };
  return { doc: d, added, replaced };
}

/** 「P1・P3」 */
export const pagesText = (nos: number[]) => nos.map((n) => `P${n}`).join('・');
