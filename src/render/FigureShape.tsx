// 簡易人型（白塗り＋黒線）。手前の人物が奥の人物の線を隠す（白で塗りつぶすため）。
import { useId } from 'react';
import { usePaper } from './paper';
import type { Figure, Vec } from '../core/types';
import { BODY, FIGURE_OUTLINE, figureGeometry, figureTransform, cropClip, cropOf, type Limb, figJoints } from '../core/figureModel';

const pts = (ps: Vec[]) => ps.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');

function LimbShape({ limb, ow }: { limb: Limb; ow: number }) {
  const paper = usePaper();
  const p = pts([...limb.points, ...(limb.isLeg ? [limb.end] : [])]);
  return (
    <g>
      <polyline points={p} fill="none" stroke="#000" strokeWidth={BODY.limbW + ow * 2} strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={p} fill="none" stroke={paper} strokeWidth={BODY.limbW} strokeLinecap="round" strokeLinejoin="round" />
      {!limb.isLeg && <circle cx={limb.end.x} cy={limb.end.y} r={BODY.handR} fill={paper} stroke="#000" strokeWidth={ow} />}
    </g>
  );
}

/** 顔の向きを示す十字線（目・口などの顔パーツは描かない） */
export function FaceMarks({ view, r, ow }: { view: string; r: number; ow: number }) {
  const w = ow * 0.8;
  const common = { fill: 'none', stroke: '#000', strokeWidth: w, strokeLinecap: 'round' as const };
  switch (view) {
    case 'front':
      return (
        <g>
          <line x1={0} y1={-r * 0.92} x2={0} y2={r * 0.92} {...common} />
          <path d={`M ${-r * 0.97} ${r * 0.1} Q 0 ${r * 0.32} ${r * 0.97} ${r * 0.1}`} {...common} />
        </g>
      );
    case 'front3q':
      return (
        <g>
          <path d={`M 0 ${-r} Q ${r * 0.95} 0 0 ${r}`} {...common} />
          <path d={`M ${-r * 0.97} ${r * 0.08} Q ${r * 0.2} ${r * 0.34} ${r * 0.97} ${r * 0.1}`} {...common} />
        </g>
      );
    case 'side':
      return (
        <g>
          <path d={`M ${r * 0.5} ${-r * 0.86} Q ${r * 1.18} 0 ${r * 0.5} ${r * 0.86}`} {...common} />
          <path d={`M ${-r * 0.1} ${r * 0.12} L ${r * 0.98} ${r * 0.12}`} {...common} />
        </g>
      );
    case 'back3q':
      return (
        <g>
          <path d={`M ${r * 0.8} ${-r * 0.58} Q ${r * 1.06} 0 ${r * 0.8} ${r * 0.58}`} {...common} />
          <path d={`M ${r * 0.5} ${r * 0.14} L ${r * 0.98} ${r * 0.1}`} {...common} />
        </g>
      );
    default:
      return null; // 後ろ向き：顔は見えない
  }
}

export function FigureShape({ fig }: { fig: Figure }) {
  const paper = usePaper();
  const clipId = useId().replace(/:/g, '_');
  const g = figureGeometry(fig.view, figJoints(fig));
  const clip = cropClip(g, cropOf(fig));
  const ow = FIGURE_OUTLINE / Math.max(0.05, fig.scale);
  const v = fig.view;

  const torso = (
    <g key="torso">
      <polygon points={pts(g.torsoPoly)} fill={paper} stroke="#000" strokeWidth={ow} strokeLinejoin="round" />
    </g>
  );
  const neck = (
    <g key="neck">
      <line x1={g.chest.x} y1={g.chest.y} x2={g.head.x} y2={g.head.y} stroke="#000" strokeWidth={BODY.limbW * 0.75 + ow * 2} strokeLinecap="round" />
      <line x1={g.chest.x} y1={g.chest.y} x2={g.head.x} y2={g.head.y} stroke={paper} strokeWidth={BODY.limbW * 0.75} strokeLinecap="round" />
    </g>
  );
  const head = (
    <g key="head" transform={`translate(${g.head.x} ${g.head.y}) rotate(${g.headAngle})`}>
      <circle r={g.headR} fill={paper} stroke="#000" strokeWidth={ow} />
      <FaceMarks view={g.headView} r={g.headR} ow={ow} />
    </g>
  );
  const L = (l: Limb, k: string) => <LimbShape key={k} limb={l} ow={ow} />;

  // 描く順番（先が奥）
  let parts;
  if (v === 'front') {
    parts = [L(g.legs.L, 'lL'), L(g.legs.R, 'lR'), torso, neck, head, L(g.arms.L, 'aL'), L(g.arms.R, 'aR')];
  } else if (v === 'back') {
    parts = [L(g.arms.L, 'aL'), L(g.arms.R, 'aR'), L(g.legs.L, 'lL'), L(g.legs.R, 'lR'), torso, neck, head];
  } else {
    parts = [L(g.arms.L, 'aL'), L(g.legs.L, 'lL'), torso, neck, head, L(g.legs.R, 'lR'), L(g.arms.R, 'aR')];
  }
  if (!clip) return <g transform={figureTransform(fig)}>{parts}</g>;
  // 写す範囲の外は切り取る（まっすぐな切れ目）
  return (
    <g transform={figureTransform(fig)}>
      <defs>
        <clipPath id={`fc${clipId}`}>
          <polygon points={pts(clip)} />
        </clipPath>
      </defs>
      <g clipPath={`url(#fc${clipId})`}>{parts}</g>
    </g>
  );
}
