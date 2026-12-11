import { newId } from './ids';
import { migrateProject } from './migrate';
import type { ProjectDoc } from './types';

/**
 * アプリに入っているサンプル作品（3アプリ共通の物語。顔のないオリジナルキャラ）。
 * 「作る側へ」（1ページ・4コマ）：主人公は「わたし」（特徴のないパペット）
 * 中身は public/samples の作品ファイル。入れるたびに新しいIDで保存し、isSample の印を付ける。
 */
export const SAMPLE_PROJECT_FILES = ['/samples/sample-tsukuru-project.json'];

/** 作品ファイルの中身から、サンプル作品を作る（新しいID・サンプルの印つき） */
export function sampleFromRaw(raw: unknown, now = Date.now()): ProjectDoc {
  const doc = migrateProject(raw);
  return { ...doc, id: newId('prj'), createdAt: now, updatedAt: now, isSample: true };
}

export function isSampleProject(doc: Pick<ProjectDoc, 'isSample'>): boolean {
  return doc.isSample === true;
}
