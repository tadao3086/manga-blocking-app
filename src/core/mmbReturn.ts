// ============================================================
// MANGA MASTER BASE へ送るファイル（画像ネームの受け渡し）
// 1つの作品（＝MANGA MASTER BASE の1話）の全ページについて、
// 「ページ全体の画像ネームPNG」と「ChatGPTに貼る文章（共通作画指示文＋そのページの補助情報シート）」を1つのファイルにまとめる。
// 外部には送らない。本人が端末に保存し、MANGA MASTER BASE で「取り込む」ときに選ぶ。
// ============================================================
import { APP_VERSION } from './constants';
import { COMMON_INSTRUCTIONS, pageNotes, pasteText } from './notes';
import { pageNo } from './pageNo';
import type { ProjectDoc } from './types';

export const MMB_RETURN_FORMAT = 'mmb-name-return';

export interface MmbReturnPage {
  page: number; // 1から
  image: string; // data:image/png;base64,…（ページ全体）
  text: string; // ChatGPTに貼る文章（そのページだけ）
}
export interface MmbReturnFile {
  format: typeof MMB_RETURN_FORMAT;
  version: 1;
  app: 'manga-name-tool';
  appVersion: string;
  exportedAt: string;
  project: { id: string; name: string };
  pages: MmbReturnPage[];
}

/** ページの文章：共通作画指示文＋そのページの補助情報シート（添付はページ全体の画像1枚） */
export function pageText(doc: ProjectDoc, pageId: string, pageImageName: string): string {
  return pasteText(COMMON_INSTRUCTIONS, [pageNotes(doc, pageId, { page: pageImageName, panels: new Map() })]);
}

export function buildMmbReturn(doc: ProjectDoc, images: { pageId: string; fileName: string; dataUrl: string }[], now = new Date()): MmbReturnFile {
  return {
    format: MMB_RETURN_FORMAT,
    version: 1,
    app: 'manga-name-tool',
    appVersion: APP_VERSION,
    exportedAt: now.toISOString(),
    project: { id: doc.id, name: doc.name },
    pages: doc.pageOrder.map((pid) => {
      const no = pageNo(doc, pid); // 話の中の番号（3ページ目だけの作品なら3）
      const img = images.find((x) => x.pageId === pid);
      if (!img) throw new Error(`P${no} の画像がありません。`);
      return { page: no, image: img.dataUrl, text: pageText(doc, pid, img.fileName) };
    }),
  };
}

export function mmbReturnFileName(doc: ProjectDoc) {
  const safe = doc.name.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'project';
  return `${safe}_MANGA-MASTER-BASEへ.json`;
}

/** 1ページだけのファイルに分ける（MANGA MASTER BASE の受け渡し箱は1件約1.8MBまでなので、ページごとに送る） */
export function splitByPage(f: MmbReturnFile): MmbReturnFile[] {
  return f.pages.map((p) => ({ ...f, pages: [p] }));
}
