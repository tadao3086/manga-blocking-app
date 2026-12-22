// 絵の拡大・縮小（1.40.0）：2本指・％のボタン・Ctrl＋ホイールで、見る大きさだけを変える（絵の中身は変えない）
//  完成ページの仕上げ直しと、乗せるコマの切り取りで使う
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Vec } from '../core/types';
import { Icon } from './Icon';

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 8;
/** ＋−のボタンで止まる大きさ */
const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];

export interface ZoomView {
  viewBox: string;
  /** 倍率（1＝全体がちょうど入る大きさ） */
  k: number;
  /** 今見えている所のまん中（絵のピクセル） */
  center: Vec;
  /** 画面の1px が、絵の何ピクセルか */
  unit: number;
  toArt: (cx: number, cy: number) => Vec;
  /** 絵の点 at を、画面の (cx, cy) に置く（つかんだ所が指についてくる） */
  hold: (at: Vec, cx: number, cy: number, k?: number) => void;
  step: (dir: 1 | -1) => void;
  reset: () => void;
}

export function useZoomView(svg: RefObject<SVGSVGElement | null>, w: number, h: number, pad: { x: number; y: number }): ZoomView {
  const [view, setView] = useState({ k: 1, x: w / 2, y: h / 2 });
  /** 倍率1のとき、画面の1px が絵の何ピクセルか */
  const [base, setBase] = useState(1);
  const fullW = w + pad.x * 2, fullH = h + pad.y * 2;
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) setBase(Math.max(fullW / r.width, fullH / r.height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [svg, fullW, fullH]);

  const put = (k: number, x: number, y: number) => {
    const kk = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k));
    // 全体が入る大きさ以下では、まん中に置く。大きいときも、絵を見失わないように中心は絵の中に収める
    if (kk <= 1) setView({ k: kk, x: w / 2, y: h / 2 });
    else setView({ k: kk, x: Math.min(w, Math.max(0, x)), y: Math.min(h, Math.max(0, y)) });
  };
  const toArt = (cx: number, cy: number): Vec => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const hold = (at: Vec, cx: number, cy: number, k = view.k) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    const kk = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k));
    put(kk, at.x - ((cx - r.left - r.width / 2) * base) / kk, at.y - ((cy - r.top - r.height / 2) * base) / kk);
  };
  const step = (dir: 1 | -1) => {
    const next = dir > 0 ? STEPS.find((s) => s > view.k + 0.01) : STEPS.findLast((s) => s < view.k - 0.01);
    if (next) put(next, view.x, view.y);
  };

  // PC：Ctrl（⌘）＋ホイールと、トラックパッドのピンチ。画面全体の拡大にならないように止める
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      hold(toArt(e.clientX, e.clientY), e.clientX, e.clientY, view.k * Math.exp(-e.deltaY * 0.005));
    };
  });
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const on = (e: WheelEvent) => wheel.current(e);
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }, [svg]);

  const vw = fullW / view.k, vh = fullH / view.k;
  return {
    viewBox: `${view.x - vw / 2} ${view.y - vh / 2} ${vw} ${vh}`,
    k: view.k,
    center: { x: view.x, y: view.y },
    unit: base / view.k,
    toArt,
    hold,
    step,
    reset: () => put(1, w / 2, h / 2),
  };
}

/** − 100% ＋（％を押すと、全体が入る大きさに戻る） */
export function ZoomControl({ zoom }: { zoom: ZoomView }) {
  return (
    <div className="zoom-control" role="group" aria-label="見る大きさ">
      <button aria-label="縮小" disabled={zoom.k <= ZOOM_MIN + 0.001} onClick={() => zoom.step(-1)}><Icon name="minus" size={18} /></button>
      <button className="zoom-pct" aria-label={`今は${Math.round(zoom.k * 100)}%。押すと全体に戻す`} onClick={zoom.reset}>{Math.round(zoom.k * 100)}%</button>
      <button aria-label="拡大" disabled={zoom.k >= ZOOM_MAX - 0.001} onClick={() => zoom.step(1)}><Icon name="plus" size={18} /></button>
    </div>
  );
}
