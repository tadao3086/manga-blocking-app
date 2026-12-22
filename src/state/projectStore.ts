// ============================================================
// 開いている作品の編集状態：取り消し／やり直し と 自動保存。
// 編集はすべて update()（1操作=1履歴）か begin/live/commit（ドラッグ中）で行う。
// ============================================================
import { produce, type Draft } from 'immer';
import { useSyncExternalStore } from 'react';
import type { ProjectDoc } from '../core/types';
import { saveProject } from '../storage/db';

export type SaveStatus = 'saved' | 'saving' | 'error';

const HISTORY_LIMIT = 100;
const SAVE_DELAY = 400;

export interface ProjectState {
  doc: ProjectDoc;
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: SaveStatus;
}

export class ProjectStore {
  private doc: ProjectDoc;
  private past: ProjectDoc[] = [];
  private future: ProjectDoc[] = [];
  private txBase: ProjectDoc | null = null;
  private saveStatus: SaveStatus = 'saved';
  private saveTimer: number | null = null;
  private listeners = new Set<() => void>();
  private snapshot: ProjectState;
  /** まだ端末に保存していない変更がある */
  private unsaved = false;
  private editedAt = 0;

  constructor(doc: ProjectDoc) {
    this.doc = doc;
    this.snapshot = this.makeSnapshot();
  }

  // ---- React から購読 ----
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snapshot;

  private makeSnapshot(): ProjectState {
    return {
      doc: this.doc,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      saveStatus: this.saveStatus,
    };
  }
  private emit() {
    this.snapshot = this.makeSnapshot();
    this.listeners.forEach((l) => l());
  }

  get current() {
    return this.doc;
  }

  private apply(recipe: (d: Draft<ProjectDoc>) => void): boolean {
    const next = produce(this.doc, (d) => {
      recipe(d);
    });
    if (next === this.doc) return false;
    this.doc = produce(next, (d) => {
      d.updatedAt = Date.now();
    });
    return true;
  }

  /** 1回の操作（履歴に1件積む） */
  update(recipe: (d: Draft<ProjectDoc>) => void) {
    if (this.txBase) this.commit();
    const before = this.doc;
    if (!this.apply(recipe)) return;
    this.pushPast(before);
    this.afterChange();
  }

  // ---- ドラッグなど連続操作：開始→途中更新→確定（履歴は1件）／取り消し ----
  begin() {
    if (!this.txBase) this.txBase = this.doc;
  }
  live(recipe: (d: Draft<ProjectDoc>) => void) {
    if (!this.txBase) this.begin();
    if (this.apply(recipe)) this.emit();
  }
  commit() {
    const base = this.txBase;
    this.txBase = null;
    if (base && base !== this.doc) {
      this.pushPast(base);
      this.afterChange();
    }
  }
  cancel() {
    if (this.txBase) {
      this.doc = this.txBase;
      this.txBase = null;
      this.emit();
    }
  }

  undo() {
    if (this.txBase) this.cancel();
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.doc);
    this.doc = prev;
    this.afterChange();
  }
  redo() {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.doc);
    this.doc = next;
    this.afterChange();
  }

  private pushPast(d: ProjectDoc) {
    this.past.push(d);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
  }

  // ---- 自動保存 ----
  private afterChange() {
    this.saveStatus = 'saving';
    this.unsaved = true;
    this.editedAt = Date.now();
    this.emit();
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.flush(), SAVE_DELAY);
  }

  async flush() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    // 変更が無ければ書かない（クラウドから取り込んだ新しい中身を、古い中身で上書きしないため）
    if (!this.unsaved) return this.saving; // 書いている途中なら、終わるのを待つ
    this.unsaved = false;
    this.saving = this.write();
    await this.saving;
  }
  private saving: Promise<void> = Promise.resolve();
  private async write() {
    const doc = this.doc;
    try {
      await saveProject(doc);
      if (!this.unsaved) this.saveStatus = 'saved';
    } catch (e) {
      console.error(e);
      this.unsaved = true;
      this.saveStatus = 'error';
    }
    this.emit();
  }

  /** 保存待ちも操作の途中もない（クラウドの変更を取り込んでよい） */
  get isClean() {
    return !this.unsaved && !this.txBase && this.saveStatus !== 'saving';
  }
  /** 最後に直してからの時間（ミリ秒） */
  get idleMs() {
    return Date.now() - this.editedAt;
  }
  /** クラウドから取り込んだ中身に替える（null＝ほかの端末で消された）。取り消しの記録は、前の中身のものなので空にする */
  removed = false;
  replace(doc: ProjectDoc | null) {
    if (!doc) {
      this.removed = true;
      return;
    }
    this.doc = doc;
    this.past = [];
    this.future = [];
    this.emit();
  }

  get hasPendingSave() {
    return this.saveTimer !== null || this.saveStatus === 'saving';
  }
}

export function useProject(store: ProjectStore): ProjectState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
