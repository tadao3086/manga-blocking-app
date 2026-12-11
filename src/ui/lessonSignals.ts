// ============================================================
// 基礎チュートリアル用の「操作した」合図（作品データに残らない操作：ズーム・長押し・取り消し・選択）
// 画面が合図を出し、チュートリアルの帯が「今の手順を始めてから出た合図」を見て判定する。
// ============================================================
export type LessonSignal = 'zoom' | 'longpress' | 'undo' | 'select' | 'panel-open' | 'page-move' | 'export';

const EVENT = 'mnt-lesson-signal';
let seen = new Set<LessonSignal>();

export function signal(s: LessonSignal) {
  if (seen.has(s)) return;
  seen.add(s);
  window.dispatchEvent(new Event(EVENT));
}

export function signalsSinceReset(): Set<LessonSignal> {
  return seen;
}

/** 手順が変わったときに呼ぶ */
export function resetSignals() {
  seen = new Set();
}

export function onSignal(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
