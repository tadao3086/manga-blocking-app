// 差し替える画像の切り取り（1.40.0）：画像の全体を出し、使う所を●と◆で囲む（コマの「形」と同じ操作）
import { useRef, useState } from 'react';
import { dragShape, fullCrop, tidyCrop, type FinishImageRef } from '../core/finish';
import { pointsToSvg } from '../core/geometry';
import type { Vec } from '../core/types';
import { ShapeHandles, shapeIdxs } from './ShapeHandles';
import { UndoButtons, useHistory, useUndoKeys } from './useHistory';
import { useZoomView, ZoomControl } from './useZoomView';

export function FinishCrop({ image, url, initial, onDone, onClose }: {
  image: FinishImageRef;
  url?: string;
  initial?: Vec[];
  onDone: (crop: Vec[]) => void;
  onClose: () => void;
}) {
  const [crop, setCrop] = useState<Vec[]>(initial ?? fullCrop(image));
  const history = useHistory<Vec[]>(() => crop, setCrop);
  useUndoKeys(history, true);
  const gestureNo = useRef(0);
  const svg = useRef<SVGSVGElement>(null);
  const { width: w, height: h } = image;
  // まわりに、つまみを押すための余白をあける
  const pad = Math.max(w, h) * 0.08;
  const zoom = useZoomView(svg, w, h, { x: pad, y: pad });
  const touches = useRef(new Map<number, Vec>());
  /** 形を変える・見る場所を動かす・2本指で見る大きさを変える */
  const gesture = useRef<
    | { mode: 'shape'; idxs: number[]; from: Vec[]; at: Vec }
    | { mode: 'pan'; at: Vec }
    | { mode: 'pinch'; at: Vec; dist: number; k: number }
    | null
  >(null);
  const measure = () => {
    const [a, b] = [...touches.current.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  };
  const end = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId);
    gesture.current = null;
  };
  return (
    <div className="crop-screen" role="dialog" aria-label="使う所を切り取る">
      <div className="finish-crop-head">
        <h2>使う所を切り取る</h2>
        <ZoomControl zoom={zoom} />
      </div>
      <div className="crop-stage">
        <svg
          ref={svg}
          className="finish-crop-svg"
          viewBox={zoom.viewBox}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => {
            if (touches.current.size >= 2) return;
            gestureNo.current++;
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            e.currentTarget.setPointerCapture(e.pointerId);
            if (touches.current.size === 2) {
              const m = measure();
              gesture.current = { mode: 'pinch', at: zoom.toArt(m.x, m.y), dist: m.dist, k: zoom.k };
              return;
            }
            const t = e.target as Element;
            const at = zoom.toArt(e.clientX, e.clientY);
            const handle = t.closest('[data-shape]')?.getAttribute('data-shape');
            const idxs = handle ? shapeIdxs(handle) : t.closest('[data-inside]') ? [0, 1, 2, 3] : null;
            // 全体を囲んでいるときは囲みを動かせないので、見る場所を動かす
            const whole = !handle && !tidyCrop(image, crop);
            gesture.current = idxs && !whole ? { mode: 'shape', idxs, from: crop, at } : { mode: 'pan', at };
          }}
          onPointerMove={(e) => {
            if (!touches.current.has(e.pointerId)) return;
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const g = gesture.current;
            if (!g) return;
            if (g.mode === 'pinch') {
              if (touches.current.size < 2) return;
              const m = measure();
              zoom.hold(g.at, m.x, m.y, g.k * (m.dist / g.dist));
            } else if (g.mode === 'pan') {
              zoom.hold(g.at, e.clientX, e.clientY);
            } else {
              const p = zoom.toArt(e.clientX, e.clientY);
              const next = dragShape({ width: w, height: h }, g.from, g.idxs, p.x - g.at.x, p.y - g.at.y);
              if (next) {
                history.record(crop, `g${gestureNo.current}`);
                setCrop(next);
              }
            }
          }}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <rect x={0} y={0} width={w} height={h} fill="#fff" />
          {url && <image href={url} x={0} y={0} width={w} height={h} preserveAspectRatio="none" />}
          <path d={`M0,0H${w}V${h}H0Z M${pointsToSvg(crop).trim().split(/\s+/).join(' L')}Z`} fill="rgba(20,28,26,.62)" fillRule="evenodd" pointerEvents="none" />
          <polygon data-inside points={pointsToSvg(crop)} fill="transparent" stroke="#14c3a5" strokeWidth={3} vectorEffect="non-scaling-stroke" pointerEvents="all" />
          <ShapeHandles points={crop} unit={zoom.unit} />
        </svg>
      </div>
      <div className="crop-bar">
        <div className="finish-crop-note">
          <p className="hint">●で角、◆で辺を動かす。囲んだ所だけを使います</p>
          <UndoButtons history={history} />
        </div>
        <div className="crop-actions">
          <button className="btn" onClick={onClose}>やめる</button>
          <button className="btn" disabled={!tidyCrop(image, crop)} onClick={() => { history.record(crop); setCrop(fullCrop(image)); }}>全体に戻す</button>
          <button className="btn btn-primary" onClick={() => onDone(crop)}>これで決定</button>
        </div>
      </div>
    </div>
  );
}
