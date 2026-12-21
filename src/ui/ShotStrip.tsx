// ============================================================
// ショットの帯（1.37.0）：人物を選んだとき、下のバーの上に出す。
// 引き（ロング）から寄り（目だけ・部分）まで、1回押すとそのコマの大きさに合わせて切り替わる。
// ============================================================
import { SHOTS, type Shot } from '../core/ops';

/** 小さな見本の絵（枠の中の人の写り方） */
function ShotIcon({ shot }: { shot: Shot }) {
  const man = (cx: number, top: number, h: number) => {
    const r = h * 0.13;
    return (
      <g fill="#fff" stroke="currentColor" strokeWidth={1.3}>
        <circle cx={cx} cy={top + r} r={r} />
        <rect x={cx - r * 0.95} y={top + r * 2.1} width={r * 1.9} height={h * 0.42} rx={r * 0.4} />
        <rect x={cx - r * 0.85} y={top + r * 2.1 + h * 0.42} width={r * 0.75} height={h * 0.34} />
        <rect x={cx + r * 0.1} y={top + r * 2.1 + h * 0.42} width={r * 0.75} height={h * 0.34} />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 30 30" width={28} height={28} aria-hidden="true">
      <defs>
        <clipPath id={`sc-${shot}`}>
          <rect x={1} y={1} width={28} height={28} />
        </clipPath>
      </defs>
      <rect x={1} y={1} width={28} height={28} fill="#fff" stroke="currentColor" strokeWidth={1.4} />
      <g clipPath={`url(#sc-${shot})`}>
        {shot === 'long' && (
          <>
            <line x1={1} y1={23} x2={29} y2={23} stroke="currentColor" strokeWidth={0.8} opacity={0.5} />
            {man(15, 13, 11)}
          </>
        )}
        {shot === 'full' && man(15, 3, 25)}
        {shot === 'knee' && man(15, 3, 36)}
        {shot === 'bust' && man(15, 4, 56)}
        {shot === 'face' && man(15, 3, 92)}
        {shot === 'eyes' && (
          <g fill="currentColor">
            <ellipse cx={9} cy={15} rx={3} ry={4} />
            <ellipse cx={21} cy={15} rx={3} ry={4} />
          </g>
        )}
        {shot === 'part' && <rect x={10} y={8} width={10} height={15} rx={4} fill="#fff" stroke="currentColor" strokeWidth={1.3} />}
      </g>
    </svg>
  );
}

export function ShotStrip({ current, onPick }: { current: Shot | null; onPick: (s: Shot) => void }) {
  return (
    <div className="shot-strip" role="group" aria-label="ショット（引き→寄り）">
      <div className="shot-strip-label">ショット（引き ← → 寄り）</div>
      <div className="shot-row">
        {SHOTS.map((s) => (
          <button key={s.id} data-tour={`shot-${s.id}`} className={`shot-btn ${current === s.id ? 'on' : ''}`} onClick={() => onPick(s.id)} title={s.note} aria-pressed={current === s.id}>
            <ShotIcon shot={s.id} />
            <span>{s.short}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
