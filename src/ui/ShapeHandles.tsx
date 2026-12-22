// 範囲の形を変えるつまみ（1.40.0）：コマの「形」と同じ見た目。●で角、◆で辺を動かす
import type { Vec } from '../core/types';

/** unit は、画面の1px が絵の何ピクセルか（つまみを、いつも指で押せる大きさにそろえる） */
export function ShapeHandles({ points, unit }: { points: Vec[]; unit: number }) {
  const hit = 22 * unit;
  const r = 10 * unit;
  return (
    <>
      {points.map((a, i) => {
        const b = points[(i + 1) % points.length];
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return (
          <g key={`e${i}`} data-shape={`e-${i}`}>
            <circle cx={m.x} cy={m.y} r={hit} fill="transparent" pointerEvents="all" />
            <polygon points={`${m.x},${m.y - r} ${m.x + r},${m.y} ${m.x},${m.y + r} ${m.x - r},${m.y}`} fill="#fff" stroke="#14907f" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
      {points.map((p, i) => (
        <g key={`v${i}`} data-shape={`v-${i}`}>
          <circle cx={p.x} cy={p.y} r={hit} fill="transparent" pointerEvents="all" />
          <circle cx={p.x} cy={p.y} r={r * 0.95} fill="#14907f" stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </>
  );
}

/** つまみの目印（v-0・e-2 など）から、動かす角の番号を出す */
export function shapeIdxs(handle: string): number[] {
  const i = Number(handle.slice(2));
  return handle.startsWith('v-') ? [i] : [i, (i + 1) % 4];
}
