// ============================================================
// 検品の見え方（2026-12-22〜）で使う計算：吹き出しの読む順と、見開きの組み方
// ============================================================
import type { Bubble, ProjectDoc } from './types';

/** 並べ方：SNSで1枚ずつ／本の見開き（1ページ目が右ページ）／本の見開き（1ページ目が左ページ） */
export type ReadingMode = 'sns' | 'book-right' | 'book-left';
export const READING_MODES: { id: ReadingMode; name: string }[] = [
  { id: 'sns', name: '1枚ずつ' },
  { id: 'book-right', name: '見開き（1ページ目が右）' },
  { id: 'book-left', name: '見開き（1ページ目が左）' },
];

/** 見開きの組（右ページ・左ページ）。1枚ずつのときは空 */
export function spreads(doc: ProjectDoc, mode: ReadingMode): { right: string | null; left: string | null }[] {
  if (mode === 'sns') return [];
  const ids = [...doc.pageOrder];
  const out: { right: string | null; left: string | null }[] = [];
  if (mode === 'book-left') out.push({ right: null, left: ids.shift() ?? null });
  for (let i = 0; i < ids.length; i += 2) out.push({ right: ids[i], left: ids[i + 1] ?? null });
  return out;
}

/** 吹き出しの読む順：上にあるものが先、高さが重なっていれば右が先 */
function readsBefore(a: Bubble, b: Bubble): boolean {
  if (a.y + a.h <= b.y + 2) return true;
  if (b.y + b.h <= a.y + 2) return false;
  return a.x + a.w / 2 > b.x + b.w / 2;
}

export function bubblesInReadingOrder(doc: ProjectDoc, panelId: string): Bubble[] {
  const list = doc.panels[panelId].memberIds.map((id) => doc.bubbles[id]).filter((b): b is Bubble => !!b);
  return list.sort((a, b) => (readsBefore(a, b) ? -1 : readsBefore(b, a) ? 1 : 0));
}
