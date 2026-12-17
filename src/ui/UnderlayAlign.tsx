// 下敷きの位置合わせ中に、編集画面の上にかぶせる透明な板。
// 1本指で動かし、2本指で大きさを変える（パペットマンやコマは動かない）。
import { useRef } from 'react';
import { moveUnderlay, scaleUnderlay } from '../core/underlay';
import type { Rect, Vec } from '../core/types';

export function UnderlayAlign({ page, rect, toPage, onChange }: {
  page: { width: number; height: number };
  rect: Rect;
  toPage: (cx: number, cy: number) => Vec;
  onChange: (r: Rect) => void;
}) {
  const points = useRef(new Map<number, Vec>());
  const now = useRef(rect);
  now.current = rect;

  const measure = () => {
    const ps = [...points.current.values()];
    const mid = { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length };
    return { mid: toPage(mid.x, mid.y), dist: ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0 };
  };
  const end = (e: React.PointerEvent) => {
    e.stopPropagation();
    points.current.delete(e.pointerId);
  };

  return (
    <div
      className="underlay-align"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (points.current.size >= 2) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (!points.current.has(e.pointerId)) return;
        const a = measure();
        points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const b = measure();
        let r = now.current;
        if (a.dist > 10 && b.dist > 10) r = scaleUnderlay(page, r, b.dist / a.dist, a.mid);
        r = moveUnderlay(page, r, b.mid.x - a.mid.x, b.mid.y - a.mid.y);
        now.current = r;
        onChange(r);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}
