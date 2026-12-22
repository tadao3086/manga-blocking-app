// ============================================================
// 端末内保存（IndexedDB）。サーバーに送るのは、本人の MANGA MASTER BASE とつないだときのクラウド保存（state/cloud.ts）だけ。
// ============================================================
import { openDB, type IDBPDatabase } from 'idb';
import { migrateProject } from '../core/migrate';
import type { ProjectDoc, ProjectSummary } from '../core/types';

/** 端末に保存された古い形式のデータも、読み込むときに新しい形式へ変換する */
export function upgradeProject(raw: unknown): ProjectDoc {
  try {
    return migrateProject(raw);
  } catch (e) {
    console.error('migrate failed', e);
    return raw as ProjectDoc;
  }
}

const DB_NAME = 'manga-name-tool';
const DB_VERSION = 1;

interface MetaRecord {
  projectId: string;
  /** 最後にプロジェクトファイルを書き出した日時（バックアップ案内・第4段階で使用） */
  lastExportAt: number | null;
  /** バックアップの声かけを「あとで」にした期限 */
  snoozeUntil?: number | null;
}

let dbp: Promise<IDBPDatabase> | null = null;

export function projectsDb() {
  if (!dbp) {
    dbp = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'projectId' });
      },
    });
  }
  return dbp;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const all = (await (await projectsDb()).getAll('projects')) as ProjectDoc[];
  return all
    .map((p) => ({ id: p.id, name: p.name, updatedAt: p.updatedAt, pageCount: p.pageOrder.length }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadProject(id: string): Promise<ProjectDoc | undefined> {
  const raw = await (await projectsDb()).get('projects', id);
  return raw ? upgradeProject(raw) : undefined;
}

export async function saveProject(doc: ProjectDoc): Promise<void> {
  await (await projectsDb()).put('projects', doc);
}

export async function deleteProject(id: string): Promise<void> {
  const d = await projectsDb();
  await d.delete('projects', id);
  await d.delete('meta', id);
}

export async function markExported(projectId: string): Promise<void> {
  const rec: MetaRecord = { projectId, lastExportAt: Date.now(), snoozeUntil: null };
  await (await projectsDb()).put('meta', rec);
}

export async function snoozeBackup(projectId: string, until: number): Promise<void> {
  const d = await projectsDb();
  const cur = ((await d.get('meta', projectId)) as MetaRecord | undefined) ?? { projectId, lastExportAt: null };
  await d.put('meta', { ...cur, snoozeUntil: until });
}

export async function getAllMeta(): Promise<Map<string, MetaRecord>> {
  const all = (await (await projectsDb()).getAll('meta')) as MetaRecord[];
  return new Map(all.map((m) => [m.projectId, m]));
}

export type { MetaRecord };

export async function getMeta(projectId: string): Promise<MetaRecord | undefined> {
  return (await (await projectsDb()).get('meta', projectId)) as MetaRecord | undefined;
}

/** ブラウザに「この保存データを消さないで」と依頼する（効くかはブラウザ次第） */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* 対応していない環境では何もしない */
  }
  return false;
}

export async function loadAllProjects(): Promise<ProjectDoc[]> {
  const all = ((await (await projectsDb()).getAll('projects')) as unknown[]).map(upgradeProject);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
