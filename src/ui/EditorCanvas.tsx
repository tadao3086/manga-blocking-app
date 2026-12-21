// ============================================================
// ページ編集キャンバス（SVG）
//  1本指：選択・ドラッグ移動 ／ 2本指：パン＋ピンチ拡大縮小（要素ドラッグは中止）
//  Mac：ドラッグで移動、背景ドラッグ・スクロールで画面移動、ピンチ（Ctrl+ホイール）で拡大縮小
//  選択できるもの：コマ・人物・吹き出し
// ============================================================
import { signal } from './lessonSignals';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { MIN_PANEL_SIZE } from '../core/constants';
import { bbox, clamp, mapPoints, pointsToSvg } from '../core/geometry';
import { autoAssign, moveElement, movePanel, setCrop, setJoint, setPanelPoints, updateBubble, updateFigure, updatePart } from '../core/ops';
import type { Page, ProjectDoc, Rect, Vec } from '../core/types';
import { currentGutter, dragTargets, setVertices, type DragTarget } from '../core/panelOps';
import { axisExtent, axisPos, cropLine, cropOf, figureCorners, figureGeometry, JOINT_NAMES, jointDrag, jointPoints, localToPage, pageToLocal, visibleBounds, type JointName, type Placed, figJoints } from '../core/figureModel';
import { partBounds, partCorners } from '../core/partModel';
import { PageArt } from '../render/PageArt';
import { cropViewBox } from '../core/underlay';
import { UnderlayAlign } from './UnderlayAlign';
import type { Underlay } from './useUnderlay';
import type { ProjectStore } from '../state/projectStore';
import { EditAnnotations } from './EditAnnotations';

type Viewport = { s: number; tx: number; ty: number };
type HandleKind = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: HandleKind[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

type Gesture =
  | { mode: 'none' }
  | { mode: 'blocked' } // ピンチ後、全部の指が離れるまで何もしない
  | { mode: 'pending-move' | 'move'; id: string; isPanel: boolean; start: Vec; last: Vec; snap?: Snap }
  | { mode: 'pending-resize' | 'resize'; id: string; isPanel: boolean; handle: HandleKind; start: Vec; startPage: Vec; origPoints: Vec[]; origBox: Rect }
  | { mode: 'pending-scale' | 'scale'; id: string; start: Vec; pivot: Vec; pivotLocal: Vec; startDist: number; origScale: number }
  | { mode: 'pending-rotate' | 'rotate'; id: string; start: Vec; pivot: Vec; pivotLocal: Vec; startAngle: number; origRot: number }
  | { mode: 'pending-tail' | 'tail'; id: string; start: Vec }
  | { mode: 'pending-joint' | 'joint'; id: string; joint: JointName; start: Vec }
  | { mode: 'pending-crop' | 'crop'; id: string; which: 'top' | 'bottom'; start: Vec }
  | { mode: 'pending-vertex' | 'vertex'; id: string; start: Vec; startPage: Vec; targets: DragTarget[] }
  | { mode: 'pending-pan' | 'pan'; start: Vec; startVp: Viewport }
  | { mode: 'pinch'; startDist: number; startMid: Vec; startVp: Viewport };

/** 位置合わせガイド：ドラッグ開始時の外接矩形、候補の線、ここまでに動かした量 */
interface Snap {
  box0: Rect;
  startPt: Vec;
  applied: Vec;
  xs: number[];
  ys: number[];
}

export interface EditorCanvasHandle {
  fit: () => void;
  visibleCenter: () => Vec;
}

interface Props {
  store: ProjectStore;
  doc: ProjectDoc;
  page: Page;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** コマ拡大編集のときのコマ（そのコマを画面いっぱいに表示し、外側を暗くする） */
  focusPanelId?: string | null;
  /** 関節を調整中（選択中の人物に関節の点を出す） */
  jointMode?: boolean;
  /** 切れ目を手で調整中（選択中の人物に上下の切れ目のつまみを出す） */
  cropMode?: boolean;
  /** コマの形を変える（頂点・辺を動かす）。link=隣のコマの角も連動 */
  shapeMode?: { link: boolean } | null;
  /** コマをダブルタップしたとき */
  onPanelOpen?: (id: string) => void;
  /** 長押し：その場所に重なっているもの（手前から順） */
  onLongPress?: (ids: string[]) => void;
  /** 下敷き（元の漫画を薄い青で重ねる。編集画面だけ・書き出しには含めない） */
  underlays?: Underlay[];
  /** 位置を合わせている下敷き */
  alignId?: string | null;
  /** 「下敷き」ボタンを押したとき */
  onUnderlayOpen?: () => void;
  /** 位置合わせで動かしたとき */
  onUnderlayMove?: (r: Rect) => void;
}

const ACCENT = '#14907f';

/** 拡大縮小・回転の中心にする点（人物は見えている部分の中心、パーツは部品の中心） */
function pivotLocalOf(doc: ProjectDoc, id: string): Vec {
  const f = doc.figures[id];
  const b = f ? visibleBounds(f.view, figJoints(f), cropOf(f)) : partBounds(doc.parts[id].kind);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** 中心点を動かさずに倍率・角度を変えたときの位置 */
function keepPivot(el: Placed, patch: Partial<Placed>, pivotLocal: Vec, pivotPage: Vec): Partial<Placed> {
  const next = { ...el, ...patch };
  const p = localToPage(next, pivotLocal);
  return { ...patch, x: el.x + pivotPage.x - p.x, y: el.y + pivotPage.y - p.y };
}

function updatePlaced(d: ProjectDoc, id: string, patch: Partial<Placed>) {
  if (d.figures[id]) updateFigure(d, id, patch);
  else updatePart(d, id, patch);
}

function boxHandles(b: Rect): Record<HandleKind, Vec> {
  return {
    nw: { x: b.x, y: b.y }, n: { x: b.x + b.w / 2, y: b.y }, ne: { x: b.x + b.w, y: b.y },
    e: { x: b.x + b.w, y: b.y + b.h / 2 }, se: { x: b.x + b.w, y: b.y + b.h },
    s: { x: b.x + b.w / 2, y: b.y + b.h }, sw: { x: b.x, y: b.y + b.h }, w: { x: b.x, y: b.y + b.h / 2 },
  };
}

function resizeBox(o: Rect, handle: HandleKind, dx: number, dy: number, min: number): Rect {
  let l = o.x, t = o.y, r = o.x + o.w, b = o.y + o.h;
  if (handle.includes('w')) l = Math.min(l + dx, r - min);
  if (handle.includes('e')) r = Math.max(r + dx, l + min);
  if (handle.includes('n')) t = Math.min(t + dy, b - min);
  if (handle.includes('s')) b = Math.max(b + dy, t + min);
  return { x: l, y: t, w: r - l, h: b - t };
}

export const EditorCanvas = forwardRef<EditorCanvasHandle, Props>(function EditorCanvas(
  { store, doc, page, selectedId, onSelect, focusPanelId, jointMode, cropMode, shapeMode, onPanelOpen, onLongPress, underlays = [], alignId, onUnderlayOpen, onUnderlayMove },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState<Viewport>({ s: 0.3, tx: 0, ty: 0 });
  const vpRef = useRef(vp);
  vpRef.current = vp;
  const pointers = useRef(new Map<number, Vec>());
  const gesture = useRef<Gesture>({ mode: 'none' });

  const focusPanel = focusPanelId ? doc.panels[focusPanelId] : null;
  const focusKey = focusPanel ? JSON.stringify(bbox(focusPanel.points)) : '';
  const lastTap = useRef<{ id: string; t: number } | null>(null);
  const pressTimer = useRef<number | null>(null);
  const [guides, setGuides] = useState<{ xs: number[]; ys: number[] }>({ xs: [], ys: [] });
  const clearPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  /** 動かしているものの外接矩形（ページ座標） */
  const boxOf = (id: string): Rect | null => {
    const p = doc.panels[id];
    if (p) return bbox(p.points);
    const f = doc.figures[id];
    if (f) return bbox(figureCorners(f));
    const b = doc.bubbles[id];
    if (b) return { x: b.x, y: b.y, w: b.w, h: b.h };
    const pt = doc.parts[id];
    if (pt) return bbox(partCorners(pt));
    return null;
  };

  /** 吸着させる候補の線：ページの端と中央、コマの端と中央 */
  const snapLines = (id: string | string[], isPanel: boolean, box0: Rect): { xs: number[]; ys: number[] } => {
    const skip = new Set(Array.isArray(id) ? id : [id]);
    const xs = [page.width / 2], ys = [page.height / 2];
    if (isPanel) xs.push(0, page.width), ys.push(0, page.height);
    const cx = box0.x + box0.w / 2, cy = box0.y + box0.h / 2;
    const gap = currentGutter(doc, page.id) ?? 25;
    for (const pid of page.panelIds) {
      if (skip.has(pid)) continue;
      const p = doc.panels[pid];
      const b = bbox(p.points);
      if (!isPanel) {
        // 人物などは、いま重なっているコマの端と中央にだけ合わせる
        if (cx < b.x || cx > b.x + b.w || cy < b.y || cy > b.y + b.h) continue;
        xs.push(b.x, b.x + b.w / 2, b.x + b.w);
        ys.push(b.y, b.y + b.h / 2, b.y + b.h);
        continue;
      }
      // コマどうし：端・中央・角の位置、と「今のコマ間隔」だけ離れた位置
      xs.push(b.x, b.x + b.w / 2, b.x + b.w, b.x - gap, b.x + b.w + gap);
      ys.push(b.y, b.y + b.h / 2, b.y + b.h, b.y - gap, b.y + b.h + gap);
      for (const v of p.points) xs.push(v.x), ys.push(v.y);
    }
    return { xs, ys };
  };

  /** 値のどれかが候補の線に近ければ、ずれの量と線を返す */
  const nearest = (vals: number[], cands: number[]) => {
    const thr = 9 / vpRef.current.s;
    let best: { d: number; line: number } | null = null;
    for (const v of vals) for (const c of cands) {
      const dd = c - v;
      if (Math.abs(dd) < thr && (!best || Math.abs(dd) < Math.abs(best.d))) best = { d: dd, line: c };
    }
    return best;
  };

  const fit = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const W = el.clientWidth, H = el.clientHeight;
    // コマ拡大のときはそのコマ（少し周りを含む）、ふだんはページ全体
    const area = focusKey ? JSON.parse(focusKey) as Rect : { x: 0, y: 0, w: page.width, h: page.height };
    const pad = focusKey ? 28 : 16;
    const s = Math.min((W - pad * 2) / area.w, (H - pad * 2) / area.h);
    setVp({ s, tx: (W - area.w * s) / 2 - area.x * s, ty: (H - area.h * s) / 2 - area.y * s });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.width, page.height, focusPanelId]);

  const toPage = (cx: number, cy: number): Vec => {
    const r = wrapRef.current!.getBoundingClientRect();
    const v = vpRef.current;
    return { x: (cx - r.left - v.tx) / v.s, y: (cy - r.top - v.ty) / v.s };
  };

  useImperativeHandle(ref, () => ({
    fit,
    visibleCenter: () => {
      const r = wrapRef.current!.getBoundingClientRect();
      return toPage(r.left + r.width / 2, r.top + r.height / 2);
    },
  }));

  useLayoutEffect(() => {
    fit();
  }, [page.id, fit]);

  // コマ拡大中にコマの大きさが変わったら（取り消しなど）合わせ直す
  useEffect(() => {
    if (focusKey && gesture.current.mode === 'none') fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let w = el.clientWidth, h = el.clientHeight;
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - w) > 40 || Math.abs(el.clientHeight - h) > 40) {
        w = el.clientWidth; h = el.clientHeight;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = vpRef.current;
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        const s = clamp(v.s * Math.exp(-e.deltaY * 0.01), 0.05, 8);
        const px = (mx - v.tx) / v.s, py = (my - v.ty) / v.s;
        setVp({ s, tx: mx - px * s, ty: my - py * s });
        signal('zoom');
      } else {
        setVp({ ...v, tx: v.tx - e.deltaX, ty: v.ty - e.deltaY });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const threshold = (e: React.PointerEvent) => (e.pointerType === 'mouse' ? 3 : 8);

  const startPinch = () => {
    signal('zoom');
    const [a, b] = [...pointers.current.values()];
    gesture.current = {
      mode: 'pinch',
      startDist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      startMid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      startVp: vpRef.current,
    };
  };

  const busy = ['move', 'resize', 'scale', 'rotate', 'tail', 'joint', 'vertex', 'crop'];
  const isLocked = (id: string) => !!(doc.panels[id]?.locked || doc.figures[id]?.locked || doc.bubbles[id]?.locked);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    wrapRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;

    if (pointers.current.size === 2) {
      clearPress();
      // 2本目の指：要素の移動・変形を元に戻して、画面操作に切り替える
      if (busy.includes(g.mode)) store.cancel();
      startPinch();
      return;
    }
    if (pointers.current.size > 2 || g.mode === 'blocked') return;

    const target = e.target as Element;
    const start = { x: e.clientX, y: e.clientY };
    const sp = toPage(e.clientX, e.clientY);
    const handle = target.closest('[data-handle]')?.getAttribute('data-handle');
    const elId = target.closest('[data-el]')?.getAttribute('data-el');
    const panelId = target.closest('[data-panel]')?.getAttribute('data-panel');

    if (handle && selectedId && shapeMode && doc.panels[selectedId] && (handle.startsWith('v-') || handle.startsWith('e-'))) {
      const i = Number(handle.slice(2));
      const idxs = handle.startsWith('v-') ? [i] : [i, (i + 1) % 4];
      gesture.current = { mode: 'pending-vertex', id: selectedId, start, startPage: sp, targets: dragTargets(doc, selectedId, idxs, shapeMode.link) };
      return;
    }
    if (handle && selectedId && (handle === 'crop-top' || handle === 'crop-bottom') && doc.figures[selectedId]) {
      gesture.current = { mode: 'pending-crop', id: selectedId, which: handle === 'crop-top' ? 'top' : 'bottom', start };
      return;
    }
    if (handle && selectedId && handle.startsWith('j-') && doc.figures[selectedId]) {
      gesture.current = { mode: 'pending-joint', id: selectedId, joint: handle.slice(2) as JointName, start };
      return;
    }
    if (handle && selectedId) {
      const p = doc.panels[selectedId], b = doc.bubbles[selectedId];
      const f: (Placed & { id: string }) | undefined = doc.figures[selectedId] ?? doc.parts[selectedId];
      if (p && HANDLES.includes(handle as HandleKind)) {
        gesture.current = { mode: 'pending-resize', id: p.id, isPanel: true, handle: handle as HandleKind, start, startPage: sp, origPoints: p.points, origBox: bbox(p.points) };
        return;
      }
      if (b && handle === 'tail') {
        gesture.current = { mode: 'pending-tail', id: b.id, start };
        return;
      }
      if (b && handle.startsWith('b-')) {
        const r = { x: b.x, y: b.y, w: b.w, h: b.h };
        gesture.current = { mode: 'pending-resize', id: b.id, isPanel: false, handle: handle.slice(2) as HandleKind, start, startPage: sp, origPoints: [], origBox: r };
        return;
      }
      if (f && (handle === 'rot' || handle === 'scale')) {
        const pivotLocal = pivotLocalOf(doc, f.id);
        const pivot = localToPage(f, pivotLocal);
        if (handle === 'rot') {
          gesture.current = { mode: 'pending-rotate', id: f.id, start, pivot, pivotLocal, startAngle: Math.atan2(sp.y - pivot.y, sp.x - pivot.x), origRot: f.rotation };
        } else {
          gesture.current = { mode: 'pending-scale', id: f.id, start, pivot, pivotLocal, startDist: Math.max(1, Math.hypot(sp.x - pivot.x, sp.y - pivot.y)), origScale: f.scale };
        }
        return;
      }
    }
    if (elId) {
      gesture.current = { mode: 'pending-move', id: elId, isPanel: false, start, last: sp };
    } else if (panelId) {
      gesture.current = { mode: 'pending-move', id: panelId, isPanel: true, start, last: sp };
    } else {
      gesture.current = { mode: 'pending-pan', start, startVp: vpRef.current };
    }
    // 長押し（0.5秒動かさない）→ その場所に重なっているものの一覧
    clearPress();
    if (onLongPress) {
      const cx = e.clientX, cy = e.clientY;
      pressTimer.current = window.setTimeout(() => {
        pressTimer.current = null;
        const g2 = gesture.current;
        if (pointers.current.size !== 1 || !g2.mode.startsWith('pending-')) return;
        const ids: string[] = [];
        for (const el of document.elementsFromPoint(cx, cy)) {
          const id = el.getAttribute('data-el') ?? el.getAttribute('data-panel');
          if (id && !ids.includes(id)) ids.push(id);
        }
        gesture.current = { mode: 'blocked' };
        if (ids.length > 0) onLongPress(ids);
      }, 500);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;

    if (g.mode === 'pinch') {
      if (pointers.current.size < 2) return;
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const r = wrapRef.current!.getBoundingClientRect();
      const sv = g.startVp;
      const s = clamp(sv.s * (dist / g.startDist), 0.05, 8);
      const px = (g.startMid.x - r.left - sv.tx) / sv.s;
      const py = (g.startMid.y - r.top - sv.ty) / sv.s;
      setVp({ s, tx: mid.x - r.left - px * s, ty: mid.y - r.top - py * s });
      return;
    }

    if (g.mode.startsWith('pending-') && 'start' in g) {
      if (Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) <= threshold(e)) return;
      clearPress();
      if (g.mode === 'pending-pan') {
        gesture.current = { ...g, mode: 'pan' } as Gesture;
      } else {
        const id = (g as { id: string }).id;
        if (g.mode === 'pending-move') onSelect(id);
        if (isLocked(id)) {
          gesture.current = { mode: 'blocked' };
          return;
        }
        store.begin();
        gesture.current = { ...g, mode: g.mode.replace('pending-', '') } as Gesture;
        const cur0 = gesture.current;
        if (cur0.mode === 'move') {
          const box0 = boxOf(cur0.id);
          if (box0) cur0.snap = { box0, startPt: cur0.last, applied: { x: 0, y: 0 }, ...snapLines(cur0.id, cur0.isPanel, box0) };
        }
      }
    }

    const cur = gesture.current;
    const pt = toPage(e.clientX, e.clientY);
    switch (cur.mode) {
      case 'move': {
        const { id, isPanel, snap } = cur;
        let dx = pt.x - cur.last.x, dy = pt.y - cur.last.y;
        cur.last = pt;
        if (snap) {
          // 位置合わせ：端・中央が候補の線に近ければ吸着
          const raw = { x: pt.x - snap.startPt.x, y: pt.y - snap.startPt.y };
          const b = snap.box0;
          const sx = nearest([b.x + raw.x, b.x + b.w / 2 + raw.x, b.x + b.w + raw.x], snap.xs);
          const sy = nearest([b.y + raw.y, b.y + b.h / 2 + raw.y, b.y + b.h + raw.y], snap.ys);
          const total = { x: raw.x + (sx?.d ?? 0), y: raw.y + (sy?.d ?? 0) };
          dx = total.x - snap.applied.x;
          dy = total.y - snap.applied.y;
          snap.applied = total;
          setGuides({ xs: sx ? [sx.line] : [], ys: sy ? [sy.line] : [] });
        }
        store.live((d) => (isPanel ? movePanel(d, id, dx, dy) : moveElement(d, id, dx, dy)));
        break;
      }
      case 'resize': {
        const dx = pt.x - cur.startPage.x, dy = pt.y - cur.startPage.y;
        const { id, isPanel, origBox, origPoints, handle } = cur;
        // 動かしている辺を、ほかのコマの端などに吸着させる
        const lines = snapLines(id, true, origBox);
        let rx = dx, ry = dy;
        const gx: number[] = [], gy: number[] = [];
        if (handle.includes('w') || handle.includes('e')) {
          const edge = handle.includes('w') ? origBox.x + dx : origBox.x + origBox.w + dx;
          const n = nearest([edge], lines.xs);
          if (n) { rx += n.d; gx.push(n.line); }
        }
        if (handle.includes('n') || handle.includes('s')) {
          const edge = handle.includes('n') ? origBox.y + dy : origBox.y + origBox.h + dy;
          const n = nearest([edge], lines.ys);
          if (n) { ry += n.d; gy.push(n.line); }
        }
        setGuides({ xs: gx, ys: gy });
        if (isPanel) {
          const nb = resizeBox(origBox, handle, rx, ry, MIN_PANEL_SIZE);
          const pts = mapPoints(origPoints, origBox, nb);
          store.live((d) => setPanelPoints(d, id, pts));
        } else {
          const nb = resizeBox(origBox, handle, rx, ry, 40);
          store.live((d) => updateBubble(d, id, nb));
        }
        break;
      }
      case 'scale': {
        const dist = Math.hypot(pt.x - cur.pivot.x, pt.y - cur.pivot.y);
        const scale = clamp(cur.origScale * (dist / cur.startDist), 0.12, 6);
        const { id, pivotLocal, pivot } = cur;
        store.live((d) => {
          const el = d.figures[id] ?? d.parts[id];
          if (el) updatePlaced(d, id, keepPivot(el, { scale }, pivotLocal, pivot));
        });
        break;
      }
      case 'rotate': {
        const a = Math.atan2(pt.y - cur.pivot.y, pt.x - cur.pivot.x);
        let rot = cur.origRot + ((a - cur.startAngle) * 180) / Math.PI;
        rot = ((rot % 360) + 540) % 360 - 180;
        // 0・90・180度の近くに吸着
        for (const snap of [-180, -90, 0, 90, 180]) if (Math.abs(rot - snap) < 5) rot = snap;
        const { id, pivotLocal, pivot } = cur;
        store.live((d) => {
          const el = d.figures[id] ?? d.parts[id];
          if (el) updatePlaced(d, id, keepPivot(el, { rotation: rot }, pivotLocal, pivot));
        });
        break;
      }
      case 'tail': {
        const id = cur.id;
        store.live((d) => updateBubble(d, id, { tail: pt }));
        break;
      }
      case 'vertex': {
        const { targets, startPage, id } = cur;
        let dx = pt.x - startPage.x, dy = pt.y - startPage.y;
        // 自分のコマの動く角（k=1）を、ほかのコマの端・角などに吸着させる（連動して動くコマは候補から外す）
        const own = targets.filter((t) => t.panelId === id && t.k === 1);
        const moving = [...new Set(targets.map((t) => t.panelId))];
        const lines = snapLines(moving, true, bbox(doc.panels[id].points));
        const sx = nearest(own.map((t) => t.orig.x + dx), lines.xs);
        const sy = nearest(own.map((t) => t.orig.y + dy), lines.ys);
        if (sx) dx += sx.d;
        if (sy) dy += sy.d;
        setGuides({ xs: sx ? [sx.line] : [], ys: sy ? [sy.line] : [] });
        store.live((d) => setVertices(d, targets, dx, dy));
        break;
      }
      case 'crop': {
        const { id, which } = cur;
        store.live((d) => {
          const f = d.figures[id];
          if (!f) return;
          const g = figureGeometry(f.view, figJoints(f));
          const ext = axisExtent(f.view, figJoints(f));
          const at = axisPos(g, pageToLocal(f, pt));
          const c = { ...cropOf(f) };
          const MIN = 0.15; // 残す部分の最小（胴の長さに対して）
          if (which === 'top') {
            c.top = at >= ext.max - 0.04 ? null : Math.max(at, (c.bottom ?? ext.min) + MIN);
          } else {
            c.bottom = at <= ext.min + 0.04 ? null : Math.min(at, (c.top ?? ext.max) - MIN);
          }
          setCrop(d, id, c);
        });
        break;
      }
      case 'joint': {
        const { id, joint } = cur;
        store.live((d) => {
          const f = d.figures[id];
          if (!f) return;
          const local = pageToLocal(f, pt);
          setJoint(d, id, jointDrag(f.view, figJoints(f), joint, local));
        });
        break;
      }
      case 'pan': {
        const sv = cur.startVp;
        setVp({ s: sv.s, tx: sv.tx + e.clientX - cur.start.x, ty: sv.ty + e.clientY - cur.start.y });
        break;
      }
    }
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    clearPress();
    setGuides((g0) => (g0.xs.length || g0.ys.length ? { xs: [], ys: [] } : g0));
    const g = gesture.current;
    const left = pointers.current.size;

    if (g.mode === 'pinch') {
      gesture.current = left === 0 ? { mode: 'none' } : { mode: 'blocked' };
      return;
    }
    if (g.mode === 'move') {
      // 動かし終わったら、置いた位置から所属コマを決め直す
      if (!g.isPanel) {
        const id = g.id;
        store.live((d) => autoAssign(d, id));
      }
      store.commit();
    } else if (['resize', 'scale', 'rotate', 'tail', 'joint', 'vertex', 'crop'].includes(g.mode)) {
      if ((g.mode === 'resize' && !g.isPanel) || g.mode === 'scale' || g.mode === 'rotate') {
        const id = g.id;
        store.live((d) => autoAssign(d, id));
      }
      store.commit();
    } else if (g.mode === 'pending-move') {
      onSelect(g.id); // タップ＝選択
      // コマのダブルタップ → コマ拡大編集
      if (g.isPanel && onPanelOpen) {
        const now = Date.now();
        if (lastTap.current && lastTap.current.id === g.id && now - lastTap.current.t < 400) {
          lastTap.current = null;
          onPanelOpen(g.id);
        } else lastTap.current = { id: g.id, t: now };
      }
    }
    else if (g.mode === 'pending-pan') onSelect(null); // 何もない所をタップ＝選択解除
    if (left === 0) gesture.current = { mode: 'none' };
  };

  const s = vp.s;
  const hs = 12 / s; // ハンドルの見た目の大きさ
  const hitR = 22 / s; // ハンドルのつかめる範囲
  const selPanel = selectedId ? doc.panels[selectedId] : null;
  const selFig = selectedId ? doc.figures[selectedId] ?? null : null;
  const selPart = selectedId ? doc.parts[selectedId] ?? null : null;
  const placedSel = selFig ?? selPart;
  const placedCorners = selFig ? figureCorners(selFig) : selPart ? partCorners(selPart) : null;
  const selBub = selectedId ? doc.bubbles[selectedId] : null;

  const squareHandle = (key: string, p: Vec, attr: string) => (
    <g key={key} data-handle={attr} data-tour={attr === 'scale' ? 'handle-scale' : undefined}>
      <circle cx={p.x} cy={p.y} r={hitR} fill="transparent" pointerEvents="all" />
      <rect x={p.x - hs / 2} y={p.y - hs / 2} width={hs} height={hs} fill="#fff" stroke={ACCENT} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
    </g>
  );

  const aligned = alignId ? underlays.find((u) => u.id === alignId) : undefined;
  const allHidden = underlays.every((u) => u.hidden);

  return (
    <div
      ref={wrapRef}
      className="canvas-wrap"
      data-tour="canvas"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button
        className="fit-btn"
        aria-label="全体表示"
        data-tour="fit"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={fit}
      >
        全体
      </button>
      {underlays.length > 0 && !aligned && (
        <button
          className={`fit-btn underlay-btn ${allHidden ? '' : 'on'}`}
          aria-label={`下敷きの設定（${underlays.length}枚${allHidden ? '・今は隠しています' : ''}）`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onUnderlayOpen}
        >
          下敷き{underlays.length > 1 ? ` ${underlays.length}` : ''}
        </button>
      )}
      {aligned && onUnderlayMove && <UnderlayAlign key={aligned.id} page={page} rect={aligned.rect} toPage={toPage} onChange={onUnderlayMove} />}
      <svg className="canvas-svg" width="100%" height="100%">
        <g transform={`translate(${vp.tx} ${vp.ty}) scale(${s})`}>
          <rect x={4 / s} y={6 / s} width={page.width} height={page.height} fill="rgba(0,0,0,0.12)" />
          <PageArt doc={doc} page={page} guides />
          {/* 下敷き：人物は白く塗られているので、上から重ねて透かす。触っても反応しない */}
          {underlays.filter((u) => !u.hidden).map((u) => (
            // 外側の svg が切り取りの窓。中の画像は元の画素の大きさで置く。位置合わせ中は、ほかの下敷きを薄くする
            <svg
              key={u.id} className="underlay-view" x={u.rect.x} y={u.rect.y} width={u.rect.w} height={u.rect.h}
              viewBox={cropViewBox(u)} preserveAspectRatio="none" overflow="hidden" opacity={aligned && aligned !== u ? u.opacity * 0.4 : u.opacity} pointerEvents="none"
            >
              <image href={u.url} width={u.width} height={u.height} preserveAspectRatio="none" />
            </svg>
          ))}
          {aligned && (
            <rect
              className="underlay-frame" x={aligned.rect.x} y={aligned.rect.y} width={aligned.rect.w} height={aligned.rect.h}
              fill="none" stroke="#1478eb" strokeWidth={2.5} strokeDasharray="8 5" vectorEffect="non-scaling-stroke" pointerEvents="none"
            />
          )}
          <rect x={0} y={0} width={page.width} height={page.height} fill="none" stroke="#b9c2bf" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <EditAnnotations doc={doc} page={page} scale={s} />
          {focusPanel && (
            // コマ拡大：コマの外側を暗くする（外側の要素も薄く見える）
            <path
              d={`M -5000 -5000 H 10000 V 10000 H -5000 Z M ${focusPanel.points.map((p) => `${p.x} ${p.y}`).join(' L ')} Z`}
              fill="rgba(40,50,48,0.42)"
              fillRule="evenodd"
              pointerEvents="none"
            />
          )}

          {/* タッチ判定用（透明）：コマ → 人物・吹き出し（上にあるものが優先） */}
          {page.panelIds.map((id) => (
            <polygon key={id} data-panel={id} data-tour="panel" points={pointsToSvg(doc.panels[id].points)} fill="transparent" stroke="transparent" strokeWidth={20 / s} pointerEvents="all" />
          ))}
          {page.layerOrder.map((id) => {
            const f = doc.figures[id];
            if (f) return <polygon key={id} data-el={id} data-tour="figure" points={pointsToSvg(figureCorners(f))} fill="transparent" pointerEvents="all" />;
            const b = doc.bubbles[id];
            if (b) return <rect key={id} data-el={id} data-tour="bubble" x={b.x} y={b.y} width={b.w} height={b.h} fill="transparent" pointerEvents="all" />;
            const pt = doc.parts[id];
            if (pt) return <polygon key={id} data-el={id} data-tour="part" points={pointsToSvg(partCorners(pt))} fill="transparent" pointerEvents="all" />;
            return null;
          })}

          {/* 位置合わせガイド（ドラッグ中だけ・書き出しには含めない） */}
          {guides.xs.map((x, i) => (
            <line key={`gx${i}`} x1={x} y1={-60} x2={x} y2={page.height + 60} stroke="#e0457b" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}
          {guides.ys.map((y, i) => (
            <line key={`gy${i}`} x1={-60} y1={y} x2={page.width + 60} y2={y} stroke="#e0457b" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}

          {/* 選択表示（色付き・書き出しには含めない） */}
          {selPanel && (
            <g>
              <polygon points={pointsToSvg(selPanel.points)} fill="rgba(20,144,127,0.08)" stroke={ACCENT} strokeWidth={3} vectorEffect="non-scaling-stroke" pointerEvents="none" />
              {!selPanel.locked && !shapeMode && Object.entries(boxHandles(bbox(selPanel.points))).map(([k, p]) => squareHandle(k, p, k))}
              {!selPanel.locked && shapeMode && (
                <>
                  {selPanel.points.map((a, i) => {
                    const b = selPanel.points[(i + 1) % selPanel.points.length];
                    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                    const r = hs * 0.75;
                    return (
                      <g key={`e${i}`} data-handle={`e-${i}`}>
                        <circle cx={m.x} cy={m.y} r={hitR} fill="transparent" pointerEvents="all" />
                        <polygon points={`${m.x},${m.y - r} ${m.x + r},${m.y} ${m.x},${m.y + r} ${m.x - r},${m.y}`} fill="#fff" stroke={ACCENT} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
                      </g>
                    );
                  })}
                  {selPanel.points.map((p, i) => (
                    <g key={`v${i}`} data-handle={`v-${i}`} data-tour="panel-vertex">
                      <circle cx={p.x} cy={p.y} r={hitR} fill="transparent" pointerEvents="all" />
                      <circle cx={p.x} cy={p.y} r={hs * 0.7} fill={ACCENT} stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    </g>
                  ))}
                </>
              )}
            </g>
          )}
          {placedSel && placedCorners && (() => {
            const cs = placedCorners;
            const selFig = placedSel;
            const topMid = { x: (cs[0].x + cs[1].x) / 2, y: (cs[0].y + cs[1].y) / 2 };
            const center = { x: (cs[0].x + cs[2].x) / 2, y: (cs[0].y + cs[2].y) / 2 };
            const len = Math.hypot(topMid.x - center.x, topMid.y - center.y) || 1;
            const knob = { x: topMid.x + ((topMid.x - center.x) / len) * (34 / s), y: topMid.y + ((topMid.y - center.y) / len) * (34 / s) };
            return (
              <g>
                <polygon points={pointsToSvg(cs)} fill="none" stroke={ACCENT} strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                {!selFig.locked && jointMode && doc.figures[selFig.id] && (() => {
                  const fg = doc.figures[selFig.id];
                  const jp = jointPoints(fg.view, figJoints(fg));
                  return JOINT_NAMES.map((n) => {
                    const p = localToPage(fg, jp[n].p);
                    return (
                      <g key={n} data-handle={`j-${n}`} data-tour="joint-handle">
                        <circle cx={p.x} cy={p.y} r={18 / s} fill="transparent" pointerEvents="all" />
                        <circle cx={p.x} cy={p.y} r={hs * 0.62} fill={jp[n].far ? '#9fd6cc' : ACCENT} stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                      </g>
                    );
                  });
                })()}
                {!selFig.locked && cropMode && doc.figures[selFig.id] && (() => {
                  const fg = doc.figures[selFig.id];
                  const g = figureGeometry(fg.view, figJoints(fg));
                  const ext = axisExtent(fg.view, figJoints(fg));
                  const c = cropOf(fg);
                  return (['top', 'bottom'] as const).map((which) => {
                    const at = c[which];
                    const active = at !== null;
                    const [l0, l1] = cropLine(g, active ? at : which === 'top' ? ext.max : ext.min);
                    const a = localToPage(fg, l0), b = localToPage(fg, l1);
                    // つまみは線の右端（画面で右にある方）
                    const knob = a.x > b.x ? a : b;
                    const r = hs * 0.95;
                    return (
                      <g key={which}>
                        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={active ? '#e0457b' : '#9aa6a2'} strokeWidth={active ? 2.5 : 1.5} strokeDasharray="7 5" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                        <g data-handle={`crop-${which}`}>
                          <circle cx={knob.x} cy={knob.y} r={hitR} fill="transparent" pointerEvents="all" />
                          <circle cx={knob.x} cy={knob.y} r={r} fill={active ? '#e0457b' : '#fff'} stroke="#e0457b" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                          {/* ハサミの印 */}
                          <g stroke={active ? '#fff' : '#e0457b'} strokeWidth={1.6} fill="none" vectorEffect="non-scaling-stroke" pointerEvents="none">
                            <circle cx={knob.x - r * 0.42} cy={knob.y - r * 0.3} r={r * 0.2} vectorEffect="non-scaling-stroke" />
                            <circle cx={knob.x - r * 0.42} cy={knob.y + r * 0.3} r={r * 0.2} vectorEffect="non-scaling-stroke" />
                            <line x1={knob.x - r * 0.25} y1={knob.y - r * 0.2} x2={knob.x + r * 0.5} y2={knob.y + r * 0.3} vectorEffect="non-scaling-stroke" />
                            <line x1={knob.x - r * 0.25} y1={knob.y + r * 0.2} x2={knob.x + r * 0.5} y2={knob.y - r * 0.3} vectorEffect="non-scaling-stroke" />
                          </g>
                        </g>
                      </g>
                    );
                  });
                })()}
                {!selFig.locked && !(jointMode && doc.figures[selFig.id]) && !(cropMode && doc.figures[selFig.id]) && (
                  <>
                    <line x1={topMid.x} y1={topMid.y} x2={knob.x} y2={knob.y} stroke={ACCENT} strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                    <g data-handle="rot" data-tour="handle-rot">
                      <circle cx={knob.x} cy={knob.y} r={hitR} fill="transparent" pointerEvents="all" />
                      <circle cx={knob.x} cy={knob.y} r={hs * 0.75} fill={ACCENT} stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    </g>
                    {cs.map((p, i) => squareHandle(`sc${i}`, p, 'scale'))}
                  </>
                )}
              </g>
            );
          })()}
          {selBub && (
            <g>
              <rect x={selBub.x} y={selBub.y} width={selBub.w} height={selBub.h} fill="none" stroke={ACCENT} strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
              {!selBub.locked && (
                <>
                  {Object.entries(boxHandles({ x: selBub.x, y: selBub.y, w: selBub.w, h: selBub.h })).map(([k, p]) => squareHandle(k, p, `b-${k}`))}
                  {selBub.tailType !== 'none' && (
                    <g data-handle="tail" data-tour="handle-tail">
                      <circle cx={selBub.tail.x} cy={selBub.tail.y} r={hitR} fill="transparent" pointerEvents="all" />
                      <circle cx={selBub.tail.x} cy={selBub.tail.y} r={hs * 0.7} fill="#fff" stroke={ACCENT} strokeWidth={3} vectorEffect="non-scaling-stroke" />
                    </g>
                  )}
                </>
              )}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
});
