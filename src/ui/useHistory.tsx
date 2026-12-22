// ひとつ前に戻す・進める（1.40.0）：完成ページの仕上げ直しと、切り取りの画面で使う
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

const LIMIT = 100;

export interface History<T> {
  canUndo: boolean;
  canRedo: boolean;
  /** 変える直前の状態を覚える。同じ key が続く間（指を離すまで・スライダーを動かす間）は1回分にまとめる */
  record: (before: T, key?: string) => void;
  /** まとまりを終える（次の変更は、別の1回になる） */
  cut: () => void;
  undo: () => void;
  redo: () => void;
}

/** now は今の状態を返し、apply はその状態にする */
export function useHistory<T>(now: () => T, apply: (v: T) => void): History<T> {
  const h = useRef<{ past: T[]; future: T[]; key?: string }>({ past: [], future: [] });
  const [can, setCan] = useState({ undo: false, redo: false });
  const fns = useRef({ now, apply });
  useEffect(() => {
    fns.current = { now, apply };
  });
  const sync = () => setCan({ undo: h.current.past.length > 0, redo: h.current.future.length > 0 });
  const record = useCallback((before: T, key?: string) => {
    const c = h.current;
    if (key && c.key === key) return;
    c.past = [...c.past, before].slice(-LIMIT);
    c.future = [];
    c.key = key;
    sync();
  }, []);
  const cut = useCallback(() => {
    h.current.key = undefined;
  }, []);
  const undo = useCallback(() => {
    const c = h.current;
    const v = c.past.pop();
    if (v === undefined) return;
    c.future.push(fns.current.now());
    c.key = undefined;
    fns.current.apply(v);
    sync();
  }, []);
  const redo = useCallback(() => {
    const c = h.current;
    const v = c.future.pop();
    if (v === undefined) return;
    c.past.push(fns.current.now());
    c.key = undefined;
    fns.current.apply(v);
    sync();
  }, []);
  return { canUndo: can.undo, canRedo: can.redo, record, cut, undo, redo };
}

export function UndoButtons({ history }: { history: Pick<History<unknown>, 'canUndo' | 'canRedo' | 'undo' | 'redo'> }) {
  return (
    <div className="undo-buttons">
      <button className="icon-btn small" aria-label="ひとつ前に戻す" disabled={!history.canUndo} onClick={history.undo}><Icon name="undo" /></button>
      <button className="icon-btn small" aria-label="ひとつ先に進める" disabled={!history.canRedo} onClick={history.redo}><Icon name="redo" /></button>
    </div>
  );
}

/** PC：⌘Z／Ctrl＋Z で戻す、⇧ を足すか Ctrl＋Y で進める */
export function useUndoKeys(history: Pick<History<unknown>, 'undo' | 'redo'>, on: boolean) {
  const { undo, redo } = history;
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [undo, redo, on]);
}
