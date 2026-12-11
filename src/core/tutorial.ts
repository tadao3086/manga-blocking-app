// ============================================================
// チュートリアルの共通の道具（コマを読む順に並べる など）。画面に依存しない。
// 「見本をまねして作ろう：今日からマンガ家」は配布版では削除（2026-12-12）。
// お手本の作品を開くときは、3アプリ共通のサンプル「作る側へ」を使う
// ============================================================
import { panelLabels, readingOrder } from './labels';
import type { ProjectDoc } from './types';

export const TUTORIAL_SAMPLE_PROJECT = '/samples/sample-tsukuru-project.json';

/** 1ページ目のコマを読む順に */
export function tutorialPanels(doc: ProjectDoc): string[] {
  const page = doc.pages[doc.pageOrder[0]];
  if (!page) return [];
  return readingOrder(page.panelIds.map((id) => doc.panels[id]).filter(Boolean));
}

export function tutorialPanelLabel(doc: ProjectDoc, index: number): string {
  const page = doc.pages[doc.pageOrder[0]];
  const ids = tutorialPanels(doc);
  if (!page || !ids[index]) return `${index + 1}コマ目`;
  return panelLabels(page.panelIds.map((id) => doc.panels[id])).get(ids[index]) ?? `${index + 1}コマ目`;
}
