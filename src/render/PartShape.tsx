// パーツ（顔・目元・口元・手・足）の描画。白塗り＋黒線。
import { faceView } from '../core/partModel';
import { usePaper } from './paper';
import { placedTransform } from '../core/figureModel';
import type { PartCloseup } from '../core/types';
import { FIGURE_OUTLINE } from '../core/figureModel';
import { FaceMarks } from './FigureShape';

type Tube = { d: string; w: number };

/** 太い線（指など）と面（手のひらなど）を、輪郭が一体になるように描く */
function Solid({ shapes, tubes, ow }: { shapes: string[]; tubes: Tube[]; ow: number }) {
  const paper = usePaper();
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <g fill="#000" stroke="#000" strokeWidth={ow * 2}>
        {shapes.map((d, i) => <path key={i} d={d} />)}
      </g>
      {tubes.map((t, i) => <path key={`b${i}`} d={t.d} fill="none" stroke="#000" strokeWidth={t.w + ow * 2} />)}
      <g fill={paper} stroke="none">
        {shapes.map((d, i) => <path key={i} d={d} />)}
      </g>
      {tubes.map((t, i) => <path key={`w${i}`} d={t.d} fill="none" stroke={paper} strokeWidth={t.w} />)}
    </g>
  );
}

const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} H ${x + r} Q ${x} ${y + h} ${x} ${y + h - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;

function PartBody({ p, ow }: { p: PartCloseup; ow: number }) {
  const paper = usePaper();
  const view = faceView(p.kind);
  if (view) {
    return (
      <g>
        <circle r={50} fill={paper} stroke="#000" strokeWidth={ow} />
        <FaceMarks view={view} r={50} ow={ow} />
      </g>
    );
  }
  const line = { fill: 'none', stroke: '#000', strokeWidth: ow, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (p.kind) {
    case 'icon-face':
      // 顔アイコン（1.37.0）：丸い枠の中に顔、しっぽ付き。画面外の話し手・コマ隅のリアクション用
      return (
        <g>
          <path d="M 30 50 L 58 86 L 50 40 Z" fill={paper} stroke="#000" strokeWidth={ow * 1.2} strokeLinejoin="round" />
          <circle r={64} fill={paper} stroke="#000" strokeWidth={ow * 1.2} />
          <circle cy={4} r={34} fill={paper} stroke="#000" strokeWidth={ow} />
          <g transform="translate(0 4)">
            <FaceMarks view="front" r={34} ow={ow} />
          </g>
        </g>
      );
    case 'eyes':
      // 標準の開いた目（表情は付けない）
      return (
        <g>
          {[-46, 46].map((cx) => (
            <g key={cx} transform={`translate(${cx} 0)`}>
              <path d="M -38 2 Q 0 -30 38 2 Q 0 26 -38 2 Z" {...line} fill={paper} />
              <circle r={13} {...line} fill={paper} />
              <circle r={5} fill="#000" />
            </g>
          ))}
        </g>
      );
    case 'mouth':
      return (
        <g>
          <path d="M -48 4 Q -22 -22 0 -12 Q 22 -22 48 4 Q 0 34 -48 4 Z" {...line} fill={paper} />
          <path d="M -48 4 Q 0 12 48 4" {...line} />
        </g>
      );
    case 'hand-open':
      return (
        <Solid
          ow={ow}
          shapes={[rr(-24, -18, 48, 52, 14)]}
          tubes={[
            { d: 'M 0 30 L 0 66', w: 30 },
            { d: 'M -17 -10 L -22 -50', w: 11 },
            { d: 'M -6 -12 L -7 -60', w: 11 },
            { d: 'M 6 -12 L 7 -62', w: 11 },
            { d: 'M 17 -10 L 22 -52', w: 11 },
            { d: 'M -20 16 L -44 -6', w: 12 },
          ]}
        />
      );
    case 'hand-fist':
      return (
        <g>
          <Solid
            ow={ow}
            shapes={[rr(-26, -24, 52, 54, 16)]}
            tubes={[
              { d: 'M 0 26 L 0 66', w: 30 },
              { d: 'M -24 8 L 6 2', w: 12 },
            ]}
          />
          <path d="M -12 -24 L -12 -8 M 2 -24 L 2 -8 M 15 -23 L 15 -8" {...line} />
        </g>
      );
    case 'hand-point':
      return (
        <g>
          <Solid
            ow={ow}
            shapes={[rr(-26, -20, 52, 50, 16)]}
            tubes={[
              { d: 'M 0 26 L 0 66', w: 30 },
              { d: 'M -14 -14 L -14 -66', w: 11 },
              { d: 'M -24 10 L 6 4', w: 12 },
            ]}
          />
          <path d="M 2 -20 L 2 -6 M 15 -19 L 15 -6" {...line} />
        </g>
      );
    case 'hand-grab':
      return (
        <Solid
          ow={ow}
          shapes={[rr(-24, -14, 48, 46, 14)]}
          tubes={[
            { d: 'M 0 28 L 0 66', w: 30 },
            { d: 'M -17 -8 L -20 -38 Q -16 -54 -2 -50', w: 11 },
            { d: 'M -6 -10 L -6 -46 Q -2 -60 12 -54', w: 11 },
            { d: 'M 6 -10 L 8 -44 Q 12 -56 24 -48', w: 11 },
            { d: 'M 17 -8 L 20 -34 Q 26 -44 34 -36', w: 10 },
            { d: 'M -20 16 L -42 -10 Q -42 -28 -28 -30', w: 12 },
          ]}
        />
      );
    case 'foot-side':
      return (
        <Solid
          ow={ow}
          shapes={['M -46 -24 L -46 10 Q -50 28 -32 28 L 44 28 Q 62 26 56 10 Q 40 -2 6 -8 L -12 -24 Z']}
          tubes={[{ d: 'M -29 -26 L -29 -72', w: 32 }]}
        />
      );
    case 'foot-front':
      return (
        <g>
          <Solid
            ow={ow}
            shapes={['M -24 -22 L 24 -22 Q 36 6 32 26 L -32 26 Q -36 6 -24 -22 Z']}
            tubes={[{ d: 'M 0 -24 L 0 -72', w: 34 }]}
          />
          <path d="M -14 26 L -14 16 M 0 26 L 0 15 M 14 26 L 14 16" {...line} />
        </g>
      );
    default:
      return null;
  }
}

export function PartShape({ p }: { p: PartCloseup }) {
  const ow = FIGURE_OUTLINE / Math.max(0.05, p.scale);
  return (
    <g transform={placedTransform(p)}>
      <PartBody p={p} ow={ow} />
    </g>
  );
}
