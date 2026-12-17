// ============================================================
// 下敷き（元の漫画を薄い青で重ねて、なぞるための作業用の画像）の計算。
// 作品データ（ProjectDoc）には入れない：書き出すPNG・補助情報シート・バックアップには出ない。
// ============================================================
import type { Rect } from './types';

/** 保存する画像の長辺（これより大きい画像は縮める） */
export const UNDERLAY_LONG_SIDE = 2400;
export const UNDERLAY_OPACITY = 0.45;
export const UNDERLAY_MIN_OPACITY = 0.1;
/** 1ページに置ける枚数（iPhone が重くならないように） */
export const UNDERLAY_MAX = 10;
/** ページぴったりを1としたときの、一番小さい・大きい大きさ */
export const UNDERLAY_MIN_SCALE = 0.05;
export const UNDERLAY_MAX_SCALE = 4;
/** 線の色（パペットマンの黒い線と見分けるための青） */
export const UNDERLAY_RGB = [20, 120, 235] as const;

/** 下敷きの置き方（ページ座標） */
export interface UnderlaySettings {
  /** 使う範囲（画像に対する0〜1の割合）。無ければ画像全体。rect は、この範囲を置く場所 */
  crop?: Rect;
  rect: Rect;
  opacity: number;
  hidden: boolean;
}

type Size = { width: number; height: number };

/** 縦横比を変えずに、ページにぴったり収める（まん中） */
export function fitUnderlay(page: Size, image: Size): Rect {
  return fitInBox({ x: 0, y: 0, w: page.width, h: page.height }, image);
}

/** 縦横比を変えずに、枠（コマなど）の中に収める（まん中） */
export function fitInBox(box: Rect, image: Size): Rect {
  const k = Math.min(box.w / image.width, box.h / image.height);
  const w = image.width * k, h = image.height * k;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** 保存する大きさ（長辺をそろえる。小さい画像は大きくしない） */
export function shrinkSize(image: Size): Size {
  const k = Math.min(1, UNDERLAY_LONG_SIDE / Math.max(image.width, image.height));
  return { width: Math.max(1, Math.round(image.width * k)), height: Math.max(1, Math.round(image.height * k)) };
}

/** 今の幅が、ページぴったりの何倍か */
export function underlayScale(page: Size, r: Rect): number {
  return r.w / fitUnderlay(page, { width: r.w, height: r.h }).w;
}

/** 点 at を動かさずに k 倍する。小さすぎ・大きすぎにはしない */
export function scaleUnderlay(page: Size, r: Rect, k: number, at: { x: number; y: number }): Rect {
  const now = underlayScale(page, r);
  const kk = Math.min(UNDERLAY_MAX_SCALE, Math.max(UNDERLAY_MIN_SCALE, now * k)) / now;
  return { x: at.x + (r.x - at.x) * kk, y: at.y + (r.y - at.y) * kk, w: r.w * kk, h: r.h * kk };
}

/** 動かす。ページの外へ行って見失わないように、必ず一部（80、小さい画像は半分）がページに重なるようにする */
export function moveUnderlay(page: Size, r: Rect, dx: number, dy: number): Rect {
  const keepX = Math.min(80, r.w / 2), keepY = Math.min(80, r.h / 2);
  return {
    ...r,
    x: Math.min(page.width - keepX, Math.max(keepX - r.w, r.x + dx)),
    y: Math.min(page.height - keepY, Math.max(keepY - r.h, r.y + dy)),
  };
}

/** 画素を「青い線・白は透明」に変える（その場で書き換える）。暗い所ほど濃い青になる */
export function tintPixels(px: Uint8ClampedArray) {
  const [r, g, b] = UNDERLAY_RGB;
  for (let i = 0; i < px.length; i += 4) {
    const luma = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const a = ((255 - luma) * px[i + 3]) / 255;
    px[i] = r;
    px[i + 1] = g;
    px[i + 2] = b;
    px[i + 3] = a < 10 ? 0 : a; // 紙のわずかな汚れは消す
  }
}

// ---------- 切り取り（使う範囲。画像の左上を0・右下を1とした割合。元の画像は残すので、あとで広げ直せる） ----------

export const FULL_CROP: Rect = { x: 0, y: 0, w: 1, h: 1 };
/** 切り取りの一番小さい幅・高さ */
export const MIN_CROP = 0.08;

/** 切り取ったあとの大きさ（画素） */
export function croppedSize(u: Size & { crop?: Rect }): Size {
  const c = u.crop ?? FULL_CROP;
  return { width: u.width * c.w, height: u.height * c.h };
}

/** 範囲のはし（n/e/s/w の組み合わせ）を動かす。'move' は範囲ごと動かす。画像の外へは出ない */
export function adjustCrop(c: Rect, handle: string, dx: number, dy: number): Rect {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (handle === 'move') return { ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) };
  let l = c.x, t = c.y, r = c.x + c.w, b = c.y + c.h;
  if (handle.includes('w')) l = clamp(l + dx, 0, r - MIN_CROP);
  if (handle.includes('e')) r = clamp(r + dx, l + MIN_CROP, 1);
  if (handle.includes('n')) t = clamp(t + dy, 0, b - MIN_CROP);
  if (handle.includes('s')) b = clamp(b + dy, t + MIN_CROP, 1);
  return { x: l, y: t, w: r - l, h: b - t };
}

/** 切り取り範囲を、svg の viewBox（画素）にする */
export function cropViewBox(u: Size & { crop?: Rect }): string {
  const c = u.crop ?? FULL_CROP;
  return `${c.x * u.width} ${c.y * u.height} ${c.w * u.width} ${c.h * u.height}`;
}

const near = (a: Rect, b: Rect) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 2;

/** 今、ぴったり収めてある枠（ページかコマ）。自由に置いてあるなら null */
function boxOfUnderlay(page: Size, panels: Rect[], u: Size & UnderlaySettings): Rect | null {
  const size = croppedSize(u);
  const panel = panels.find((b) => near(fitInBox(b, size), u.rect)); // 横長のコマはページと幅が近いので、先に見る
  if (panel) return panel;
  // 大きく置いてあるもの（ページの6割以上）は、ページに合わせたものとして扱う
  return underlayScale(page, u.rect) >= 0.6 ? { x: 0, y: 0, w: page.width, h: page.height } : null;
}

/** 切り取りを変えたあとの位置。ページ・コマに合わせてあれば合わせ直し、自由に置いてあれば絵の位置を動かさない */
export function rectAfterCrop(page: Size, panels: Rect[], u: Size & UnderlaySettings, crop: Rect): Rect {
  const box = boxOfUnderlay(page, panels, u);
  if (box) return fitInBox(box, croppedSize({ ...u, crop }));
  const c = u.crop ?? FULL_CROP, r = u.rect;
  const kx = r.w / c.w, ky = r.h / c.h;
  return { x: r.x + (crop.x - c.x) * kx, y: r.y + (crop.y - c.y) * ky, w: crop.w * kx, h: crop.h * ky };
}

/** 画像を差し替えたあとの位置。今の場所（ページ・コマ・置いてある所）に収める */
export function rectAfterReplace(page: Size, panels: Rect[], u: Size & UnderlaySettings, image: Size): Rect {
  return fitInBox(boxOfUnderlay(page, panels, u) ?? u.rect, image);
}
