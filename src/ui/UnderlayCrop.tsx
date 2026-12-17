// 下敷きの切り取り：画像全体を出し、四角のはしを動かして使う範囲を選ぶ
import { useLayoutEffect, useRef, useState } from 'react';
import { adjustCrop, FULL_CROP } from '../core/underlay';
import type { Rect } from '../core/types';
import type { Underlay } from './useUnderlay';

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const pct = (n: number) => `${n * 100}%`;

export function UnderlayCrop({ underlay, onDone, onClose }: { underlay: Underlay; onDone: (crop: Rect) => void; onClose: () => void }) {
  const [crop, setCrop] = useState<Rect>(underlay.crop ?? FULL_CROP);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const drag = useRef<{ id: number; handle: string; x: number; y: number; from: Rect } | null>(null);

  // 画像を、空いている場所にぴったり収める（はしのつまみの分だけ余白をあける）
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => {
      const k = Math.min((el.clientWidth - 48) / underlay.width, (el.clientHeight - 48) / underlay.height);
      setSize({ w: Math.max(1, underlay.width * k), h: Math.max(1, underlay.height * k) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [underlay.width, underlay.height]);

  const end = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  return (
    <div className="crop-screen" role="dialog" aria-label="使う範囲をえらぶ">
      <h2>使う範囲をえらぶ</h2>
      <div className="crop-stage" ref={stage}>
        <div
          className="crop-paper"
          style={{ width: size.w, height: size.h }}
          onPointerDown={(e) => {
            const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-crop]')?.dataset.crop;
            if (!handle || drag.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, handle, x: e.clientX, y: e.clientY, from: crop };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            setCrop(adjustCrop(d.from, d.handle, (e.clientX - d.x) / size.w, (e.clientY - d.y) / size.h));
          }}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <img src={underlay.url} alt="" draggable={false} />
          <div className="crop-dim"><div style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }} /></div>
          <div className="crop-box" data-crop="move" style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }}>
            {HANDLES.map((h) => (
              <span
                key={h} data-crop={h} className="crop-handle"
                style={{ left: h.includes('w') ? 0 : h.includes('e') ? '100%' : '50%', top: h.includes('n') ? 0 : h.includes('s') ? '100%' : '50%' }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="crop-bar">
        <p className="hint">四角のはしを動かすと、範囲が変わります</p>
        <div className="crop-actions">
          <button className="btn" onClick={onClose}>やめる</button>
          <button className="btn" onClick={() => setCrop(FULL_CROP)}>全体に戻す</button>
          <button className="btn btn-primary" onClick={() => onDone(crop)}>これで決定</button>
        </div>
      </div>
    </div>
  );
}
