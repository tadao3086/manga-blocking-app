// ============================================================
// 完成ページの仕上げ直し（1.40.0）：完成ページのコマを範囲で囲んで消し、消えたページの上に、別に描いたコマを乗せる
//  乗せるコマは画像から使う所を切り取り、ページの上で自由に動かしたり大きさを変えたりできる
//  画像ネーム（ProjectDoc）とは別のデータ。端末の中（IndexedDB）だけに置き、バックアップには入れない
//  座標はすべて「完成ページの画像のピクセル」
// ============================================================
import { bbox, rectPoints } from './geometry';
import type { Rect, Vec } from './types';

/** 端末に保存した画像の目印（中身は finishDb の images に入れる） */
export interface FinishImageRef {
  id: string;
  width: number;
  height: number;
}

/** 消した所：4つの角（左上→右上→右下→左下）で囲んだ中を白くする。元の完成ページの画像は変えない（いつでも戻せる） */
export interface FinishRange {
  id: string;
  points: Vec[];
}

/** 上に乗せたコマ：画像から切り取った所を、ページの好きな場所に好きな大きさで置く */
export interface FinishPiece {
  id: string;
  image: FinishImageRef;
  /** 画像から切り取った範囲（画像のピクセルで4つの角）。無ければ画像の全体 */
  crop?: Vec[];
  /** 画像の全体を置く場所（ページのピクセル）。見えるのは切り取った範囲だけ */
  rect: Rect;
}

export interface FinishBorder {
  on: boolean;
  /** 枠線の太さ（ページの幅に対する割合） */
  width: number;
}

export interface FinishPage {
  id: string;
  projectId: string;
  createdAt: number;
  updatedAt: number;
  base: FinishImageRef;
  /** 消した所 */
  ranges: FinishRange[];
  /** 乗せたコマ（後ろのものほど上に重なる） */
  pieces: FinishPiece[];
  border: FinishBorder;
}

/** 読み込む画像の長辺の上限（iPhone の Safari で書き出せる大きさに収める） */
export const FINISH_MAX_SIDE = 4096;
export const DEFAULT_BORDER: FinishBorder = { on: true, width: 0.004 };
export const BORDER_MIN = 0.001;
export const BORDER_MAX = 0.02;
/** 範囲・乗せたコマの一番小さい幅と、一番大きい幅（ページの幅に対する割合） */
const MIN_FRAME = 0.03;
const MAX_PIECE = 4;

type Size = { width: number; height: number };

/** 長辺が上限を超えるときだけ縮める */
export function limitSize(s: Size, max = FINISH_MAX_SIDE): Size {
  const k = Math.min(1, max / Math.max(s.width, s.height));
  return { width: Math.max(1, Math.round(s.width * k)), height: Math.max(1, Math.round(s.height * k)) };
}

/** 枠を埋める（はみ出した所は切れる） */
export function coverRect(box: Rect, img: Size): Rect {
  const k = Math.max(box.w / img.width, box.h / img.height);
  const w = img.width * k, h = img.height * k;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** 全体が枠に入る（すき間ができることがある） */
export function containRect(box: Rect, img: Size): Rect {
  const k = Math.min(box.w / img.width, box.h / img.height);
  const w = img.width * k, h = img.height * k;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** 使っている画像の目印 */
export const imageIdsOf = (p: FinishPage) => [p.base.id, ...p.pieces.map((x) => x.image.id)];

/** 新しい範囲：見えている所のまん中に、幅の4割・高さの3割で置く（拡大しているときは、そのぶん小さく） */
export function newRangePoints(page: Size, center = { x: page.width / 2, y: page.height / 2 }, zoom = 1): Vec[] {
  const k = Math.min(zoom, 0.4 / (MIN_FRAME * 2));
  const w = (page.width * 0.4) / k, h = (page.height * 0.3) / k;
  const x = Math.min(page.width - w, Math.max(0, center.x - w / 2));
  const y = Math.min(page.height - h, Math.max(0, center.y - h / 2));
  return rectPoints({ x, y, w, h });
}

/** 画像の全体を囲む4つの角 */
export const fullCrop = (img: Size): Vec[] => rectPoints({ x: 0, y: 0, w: img.width, h: img.height });

/** 切り取った範囲が points を埋める（cover）・全部入る（contain）ように、画像の全体を置く場所を決める */
export function fitRect(points: Vec[], img: Size, crop: Vec[] | undefined, how: 'cover' | 'contain'): Rect {
  const c = bbox(crop ?? fullCrop(img));
  const t = (how === 'cover' ? coverRect : containRect)(bbox(points), { width: c.w, height: c.h });
  const k = t.w / c.w;
  return { x: t.x - c.x * k, y: t.y - c.y * k, w: img.width * k, h: img.height * k };
}

/** 全体を選んだだけなら「切り取りなし」にそろえる */
export function tidyCrop(img: Size, crop?: Vec[]): Vec[] | undefined {
  const full = fullCrop(img);
  return !crop || crop.every((p, i) => Math.abs(p.x - full[i].x) < 0.5 && Math.abs(p.y - full[i].y) < 0.5) ? undefined : crop;
}

/** コマを乗せる：最初は、消した所（無ければページのまん中）に全体が入る大きさ */
export function newPiece(page: Size, id: string, img: FinishImageRef, crop: Vec[] | undefined, range?: FinishRange): FinishPiece {
  const c = tidyCrop(img, crop);
  return { id, image: img, crop: c, rect: fitRect(range?.points ?? newRangePoints(page), img, c, 'contain') };
}

/** 乗せたコマの、ページの上での形 */
export function pieceShape(f: FinishPiece): Vec[] {
  const k = f.rect.w / f.image.width;
  return (f.crop ?? fullCrop(f.image)).map((p) => ({ x: f.rect.x + p.x * k, y: f.rect.y + p.y * k }));
}

/** 切り取り直す：まん中と幅は、できるだけ今のまま */
export function recropPiece(f: FinishPiece, crop?: Vec[]): FinishPiece {
  const c = tidyCrop(f.image, crop);
  const now = bbox(pieceShape(f));
  return { ...f, crop: c, rect: fitRect(rectPoints(now), f.image, c, 'contain') };
}

/** 消した所をぴったり埋める：はみ出す分は、消した所の形に合わせて切り取る（斜めのコマでもすき間が出ない） */
export function fillRange(f: FinishPiece, range: FinishRange): FinishPiece {
  const rect = fitRect(range.points, f.image, f.crop, 'cover');
  const k = rect.w / f.image.width;
  const crop = range.points.map((p) => ({
    x: Math.min(f.image.width, Math.max(0, (p.x - rect.x) / k)),
    y: Math.min(f.image.height, Math.max(0, (p.y - rect.y) / k)),
  }));
  return { ...f, rect, crop: tidyCrop(f.image, crop) };
}

/** 点 at を動かさずに k 倍する（小さすぎ・大きすぎにはしない） */
export function scalePiece(page: Size, f: FinishPiece, k: number, at?: Vec): FinishPiece {
  const b = bbox(pieceShape(f));
  const kk = Math.min((page.width * MAX_PIECE) / b.w, Math.max((page.width * MIN_FRAME) / Math.min(b.w, b.h), k));
  const p = at ?? { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const r = f.rect;
  return { ...f, rect: { x: p.x + (r.x - p.x) * kk, y: p.y + (r.y - p.y) * kk, w: r.w * kk, h: r.h * kk } };
}

/** コマを動かす。ページの外へは出しきらない */
export function movePiece(page: Size, f: FinishPiece, dx: number, dy: number): FinishPiece {
  const b = bbox(pieceShape(f));
  const keep = Math.min(b.w, b.h, page.width * MIN_FRAME);
  const cx = Math.min(page.width - keep - b.x, Math.max(keep - b.x - b.w, dx));
  const cy = Math.min(page.height - keep - b.y, Math.max(keep - b.y - b.h, dy));
  return { ...f, rect: { ...f.rect, x: f.rect.x + cx, y: f.rect.y + cy } };
}

/** いちばん重なっている消した所（ぴったり埋めるときの相手） */
export function rangeUnder(ranges: FinishRange[], f: FinishPiece): FinishRange | undefined {
  const a = bbox(pieceShape(f));
  const over = (r: FinishRange) => {
    const b = bbox(r.points);
    return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  };
  return ranges.reduce<FinishRange | undefined>((best, r) => (over(r) > (best ? over(best) : 0) ? r : best), undefined);
}

/** 回る向きつきの面積（裏返ると符号が変わる） */
const turn = (ps: Vec[]) => ps.reduce((a, p, i) => { const q = ps[(i + 1) % ps.length]; return a + (p.x * q.y - q.x * p.y) / 2; }, 0);

/**
 * 範囲の形を変える（コマの「形」と同じ考え方：●は角1つ、◆は辺＝両はしの角2つ、全部なら範囲ごと動く）。
 * from は指を置いたときの形。画像の外には出さず、つぶれたり裏返ったりする形にはしない（そのときは null）
 */
export function dragShape(area: Size, from: Vec[], idxs: number[], dx: number, dy: number): Vec[] | null {
  if (idxs.length === 2) {
    // 辺は、辺に直角な向きにだけ動かす（指が横にぶれても、形がゆがまない）
    const p = from[idxs[0]], q = from[idxs[1]];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const n = { x: -(q.y - p.y) / len, y: (q.x - p.x) / len };
    const d = dx * n.x + dy * n.y;
    dx = n.x * d;
    dy = n.y * d;
  }
  const b = bbox(idxs.map((i) => from[i]));
  const x = Math.min(area.width - b.x - b.w, Math.max(-b.x, dx));
  const y = Math.min(area.height - b.y - b.h, Math.max(-b.y, dy));
  const points = from.map((v, i) => (idxs.includes(i) ? { x: v.x + x, y: v.y + y } : v));
  const min = area.width * MIN_FRAME;
  const box = bbox(points);
  const area0 = turn(from), area1 = turn(points);
  if (box.w < min || box.h < min || Math.abs(area1) < min * min || Math.sign(area1) !== Math.sign(area0)) return null;
  return points;
}

/** 枠線の太さ（ページのピクセル） */
export function borderPx(page: Size, border: FinishBorder): number {
  return Math.max(1, page.width * Math.min(BORDER_MAX, Math.max(BORDER_MIN, border.width)));
}

/** 書き出しのファイル名 */
export function finishFileName(projectName: string, index: number) {
  const safe = projectName.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 30) || 'manga';
  return `${safe}_仕上げ${index + 1}.png`;
}
