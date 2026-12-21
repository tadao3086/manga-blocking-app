// ============================================================
// 画像ネームPNGの書き出し（第3段階 3-A）
// 編集画面と同じ描画（PageArt）からSVGを作り、Canvasで固定サイズの白黒PNGにする。
// 選択枠・ガイド・人物ID・話者・カメラの印など、編集用の表示は PageArt に含まれないので入らない。
// ============================================================
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { figureCorners } from '../core/figureModel';
import { bbox } from '../core/geometry';
import { partCorners } from '../core/partModel';
import type { Page, ProjectDoc, Rect, Vec } from '../core/types';
import { PageArt } from '../render/PageArt';

/** 【暫定】書き出す画像の長い辺のピクセル数。仕様では未決定のため試作値（2026-11 合意） */
export const EXPORT_LONG_SIDE = 2048;

export interface ExportImage {
  kind: 'page' | 'panel';
  pageId: string;
  panelId?: string;
  fileName: string;
  width: number;
  height: number;
  blob: Blob;
}

const pad3 = (n: number) => String(n).padStart(3, '0');

/** コマの変わらない短い番号（ファイル名用）。同じページ内で重なれば長くする */
export function panelShortIds(page: Page): Map<string, string> {
  for (let len = 6; len <= 12; len += 2) {
    const m = new Map(page.panelIds.map((id) => [id, id.replace(/^pnl_/, '').slice(0, len)]));
    if (new Set(m.values()).size === m.size) return m;
  }
  return new Map(page.panelIds.map((id) => [id, id.replace(/^pnl_/, '')]));
}

export function pageFileName(pageIndex: number) {
  return `page-${pad3(pageIndex + 1)}-full.png`;
}

export function panelFileName(pageIndex: number, shortId: string) {
  return `page-${pad3(pageIndex + 1)}-panel-${shortId}.png`;
}

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** コマごとのPNGで切り出す範囲：コマ＋（はみ出し許可なら）所属する要素のはみ出し部分 */
export function panelCropRect(doc: ProjectDoc, panelId: string): Rect {
  const p = doc.panels[panelId];
  let r = bbox(p.points);
  for (const id of p.memberIds) {
    const b0 = doc.bubbles[id];
    // 枠からはみ出す・画面外の声の吹き出し（1.36.0）は、コマのはみ出し許可がなくても入れる
    if (!p.allowOverflow && !(b0 && (b0.overflow || b0.offscreen))) continue;
    {
      const f = doc.figures[id], b = doc.bubbles[id], pt = doc.parts[id];
      let pts: Vec[] = [];
      if (f) pts = figureCorners(f);
      else if (b) pts = [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, b.tailType !== 'none' ? b.tail : { x: b.x, y: b.y }];
      else if (pt) pts = partCorners(pt);
      if (pts.length) r = union(r, bbox(pts));
    }
  }
  const m = Math.max(r.w, r.h) * 0.03; // 周りに少し白い余白
  return { x: r.x - m, y: r.y - m, w: r.w + m * 2, h: r.h + m * 2 };
}

function sizeFor(area: Rect) {
  const k = EXPORT_LONG_SIDE / Math.max(area.w, area.h);
  return { width: Math.max(1, Math.round(area.w * k)), height: Math.max(1, Math.round(area.h * k)) };
}

/** 書き出し用のSVG文字列（白背景） */
export function buildSvg(doc: ProjectDoc, page: Page, area: Rect, only?: string): { svg: string; width: number; height: number } {
  const { width, height } = sizeFor(area);
  const svg = renderToStaticMarkup(
    createElement(
      'svg',
      { xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox: `${area.x} ${area.y} ${area.w} ${area.h}` },
      createElement('rect', { x: area.x, y: area.y, width: area.w, height: area.h, fill: '#fff' }),
      createElement(PageArt, { doc, page, only }),
    ),
  );
  return { svg, width, height };
}

export async function svgToPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画像を作れませんでした（Canvasが使えません）');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    // メモリを早めに返す（iPhone対策）
    canvas.width = 1;
    canvas.height = 1;
    if (!blob) throw new Error('画像を作れませんでした（メモリ不足の可能性があります）');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 1ページ分（全体＋コマごと）を順番に作る。巨大な画像を同時に作らない */
export async function exportPageImages(
  doc: ProjectDoc,
  pageId: string,
  onProgress?: (done: number, total: number) => void,
): Promise<ExportImage[]> {
  const page = doc.pages[pageId];
  const pageIndex = doc.pageOrder.indexOf(pageId);
  const shorts = panelShortIds(page);
  const total = 1 + page.panelIds.length;
  const out: ExportImage[] = [];
  const full = buildSvg(doc, page, { x: 0, y: 0, w: page.width, h: page.height });
  out.push({ kind: 'page', pageId, fileName: pageFileName(pageIndex), width: full.width, height: full.height, blob: await svgToPng(full.svg, full.width, full.height) });
  onProgress?.(1, total);
  for (const pid of page.panelIds) {
    const s = buildSvg(doc, page, panelCropRect(doc, pid), pid);
    out.push({ kind: 'panel', pageId, panelId: pid, fileName: panelFileName(pageIndex, shorts.get(pid)!), width: s.width, height: s.height, blob: await svgToPng(s.svg, s.width, s.height) });
    onProgress?.(out.length, total);
  }
  return out;
}

/** ページ全体の画像だけを作る（MANGA MASTER BASE へ送るとき用。コマごとの画像は作らない） */
export async function exportFullPage(doc: ProjectDoc, pageId: string): Promise<ExportImage> {
  const page = doc.pages[pageId];
  const pageIndex = doc.pageOrder.indexOf(pageId);
  const full = buildSvg(doc, page, { x: 0, y: 0, w: page.width, h: page.height });
  return { kind: 'page', pageId, fileName: pageFileName(pageIndex), width: full.width, height: full.height, blob: await svgToPng(full.svg, full.width, full.height) };
}

export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}
