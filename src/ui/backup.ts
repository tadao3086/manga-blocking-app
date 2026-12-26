// ============================================================
// プロジェクトファイル（編集用バックアップ）の書き出し／読み込み
// ============================================================
import { APP_VERSION } from '../core/constants';
import { newId } from '../core/ids';
import { migrateProject } from '../core/migrate';
import { draftOriginOf } from '../core/mmbMerge';
import type { MmbOrigin, ProjectDoc } from '../core/types';
import { listProjects, markExported, saveProject } from '../storage/db';

function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function safeName(s: string) {
  return s.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'project';
}

/**
 * 書き出し。iPhoneでは共有メニュー（「ファイルに保存」を選べる）を優先し、
 * 使えない環境では通常のダウンロードにする。
 */
export async function exportProject(doc: ProjectDoc): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const payload = { app: 'manga-name-tool', appVersion: APP_VERSION, exportedAt: new Date().toISOString(), project: doc };
  const json = JSON.stringify(payload, null, 2);
  const filename = `project-backup-${safeName(doc.name)}-${stamp()}.json`;
  const file = new File([json], filename, { type: 'application/json' });

  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const isTouch = matchMedia('(pointer: coarse)').matches;
  if (isTouch && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      await markExported(doc.id);
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // 共有に失敗したらダウンロードへ
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  await markExported(doc.id);
  return 'downloaded';
}

/** 読み込み①：ファイルを読んで中身を確かめる（まだ保存しない） */
export async function readProjectFile(file: File): Promise<ProjectDoc> {
  return (await readProjectOrDraft(file)).doc;
}

/** 読み込み①：MANGA MASTER BASE の話の下書きなら、どの話かも返す（同じ話の作品に足すため） */
export async function readProjectOrDraft(file: File): Promise<{ doc: ProjectDoc; draft: MmbOrigin | null }> {
  const text = await file.text();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('ファイルの形式が正しくありません（JSONではありません）。');
  }
  const doc = migrateProject(raw);
  return { doc, draft: draftOriginOf(raw, doc) };
}

/** 同じ作品（同じID）が端末にあれば、その情報を返す */
export async function findSameProject(doc: ProjectDoc) {
  return (await listProjects()).find((p) => p.id === doc.id) ?? null;
}

/**
 * 読み込み②：保存する。
 * overwrite：同じ作品を上書き ／ copy：別の作品として残す（新しいIDと「（読み込み）」の名前）
 */
export async function saveImported(doc: ProjectDoc, mode: 'new' | 'overwrite' | 'copy', copySuffix = '（読み込み）'): Promise<ProjectDoc> {
  const out = { ...doc };
  if (mode === 'copy') {
    out.id = newId('prj');
    out.name = `${doc.name}${copySuffix}`;
  }
  out.updatedAt = Date.now();
  await saveProject(out);
  // 読み込んだファイル自体がバックアップなので、その時点を「バックアップ済み」とする
  if (mode !== 'copy') await markExported(out.id);
  return out;
}

/** 読み込み（同じ作品があれば別の作品として追加）— 互換のため残す */
export async function importProjectFile(file: File): Promise<ProjectDoc> {
  const doc = await readProjectFile(file);
  return saveImported(doc, (await findSameProject(doc)) ? 'copy' : 'new');
}
