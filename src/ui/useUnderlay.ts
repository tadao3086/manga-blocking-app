// 下敷き：画像の読み込み・青い線への変換・端末内への保存
import { useCallback, useEffect, useRef, useState } from 'react';
import { shrinkSize, tintPixels, UNDERLAY_OPACITY, type UnderlaySettings } from '../core/underlay';
import type { Rect } from '../core/types';
import { loadUnderlays, newUnderlayId, removeUnderlay, saveUnderlay, saveUnderlaySettings, type StoredUnderlay, type UnderlayImage } from '../storage/underlayDb';

export interface Underlay extends UnderlaySettings {
  id: string;
  url: string;
  width: number;
  height: number;
}

/** 選んだ画像を、青い線だけの画像（PNG）に変える */
async function toBlueLines(file: File): Promise<UnderlayImage> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const { width, height } = shrinkSize({ width: img.naturalWidth, height: img.naturalHeight });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0, width, height);
    const px = ctx.getImageData(0, 0, width, height);
    tintPixels(px.data);
    ctx.putImageData(px, 0, 0);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('toBlob');
    return { data: await blob.arrayBuffer(), type: 'image/png', width, height };
  } finally {
    URL.revokeObjectURL(src);
  }
}

const viewOf = (s: StoredUnderlay): Underlay => ({
  ...s.settings,
  id: s.id,
  url: URL.createObjectURL(new Blob([s.image.data], { type: s.image.type })),
  width: s.image.width,
  height: s.image.height,
});
const settingsOf = (u: Underlay): UnderlaySettings => ({ crop: u.crop, rect: u.rect, opacity: u.opacity, hidden: u.hidden });
const NONE: Underlay[] = [];

/** そのページの下敷き（何枚でも）。保存は端末の中だけ */
export function useUnderlays(projectId: string, pageId: string) {
  const key = `${projectId}/${pageId}`;
  const [state, setState] = useState<{ key: string; list: Underlay[] }>({ key: '', list: NONE });
  const list = state.key === key ? state.list : NONE; // ページを移った直後に、前のページの下敷きを見せない
  const now = useRef(state); // いちばん新しい状態（続けて操作しても、前の変更を失わない）
  const keyRef = useRef(key);
  useEffect(() => { keyRef.current = key; }, [key]);
  const pending = useRef<{ timer: number; changes: Map<string, UnderlaySettings> } | null>(null);

  const show = useCallback((k: string, next: Underlay[]) => {
    const keep = new Set(next.map((u) => u.url));
    for (const u of now.current.list) if (!keep.has(u.url)) URL.revokeObjectURL(u.url);
    now.current = { key: k, list: next };
    setState(now.current);
  }, []);

  /** 待っている保存を、すぐ行う */
  const flush = useCallback(async () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    await saveUnderlaySettings(p.changes).catch((e) => console.error('underlay save failed', e));
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadUnderlays(projectId, pageId)
      .then((r) => { if (!cancelled) show(`${projectId}/${pageId}`, r.map(viewOf)); })
      .catch((e) => console.error('underlay load failed', e)); // 下敷きが読めなくても、編集は続けられる
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      cancelled = true;
      void flush();
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [projectId, pageId, show, flush]);

  useEffect(() => () => {
    for (const u of now.current.list) URL.revokeObjectURL(u.url);
    now.current = { key: '', list: NONE };
  }, []);

  /** 入れる。place は画像の大きさから置き場所を決める。入れた下敷きのIDを返す（待つ間にページを移っていたら null） */
  const add = async (file: File, place: (size: { width: number; height: number }) => Rect): Promise<string | null> => {
    const image = await toBlueLines(file);
    const u: StoredUnderlay = { id: newUnderlayId(projectId, pageId), image, settings: { rect: place(image), opacity: UNDERLAY_OPACITY, hidden: false } };
    await saveUnderlay(projectId, pageId, u);
    if (keyRef.current !== key) return null;
    show(key, [...(now.current.key === key ? now.current.list : NONE), viewOf(u)]);
    return u.id;
  };

  /** 画像を差し替える。濃さは引き継ぎ、切り取りは無しに戻す */
  const replace = async (id: string, file: File, place: (old: Underlay, size: { width: number; height: number }) => Rect) => {
    const image = await toBlueLines(file);
    await flush();
    const old = now.current.list.find((u) => u.id === id);
    if (!old) return;
    const u: StoredUnderlay = { id, image, settings: { rect: place(old, image), opacity: old.opacity, hidden: false } };
    await saveUnderlay(projectId, pageId, u);
    if (keyRef.current === key) show(key, now.current.list.map((x) => (x.id === id ? viewOf(u) : x)));
  };

  /** 濃さ・位置・隠すなどを変える。id が null なら全部（保存は少し待ってまとめる） */
  const change = (id: string | null, patch: Partial<UnderlaySettings>) => {
    if (now.current.key !== key) return;
    const changes = pending.current?.changes ?? new Map<string, UnderlaySettings>();
    const next = now.current.list.map((u) => {
      if (id !== null && u.id !== id) return u;
      const v = { ...u, ...patch };
      changes.set(u.id, settingsOf(v));
      return v;
    });
    show(key, next);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { changes, timer: window.setTimeout(() => void flush(), 300) };
  };

  const remove = async (id: string) => {
    await flush();
    await removeUnderlay(id);
    if (keyRef.current === key) show(key, now.current.list.filter((u) => u.id !== id));
  };

  return { list, add, replace, change, remove };
}
