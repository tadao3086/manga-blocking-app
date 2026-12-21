// ============================================================
// 吹き出し（形9種・しっぽ3種）。画像ネームには空の吹き出しだけを描く（セリフは描かない）。
// ============================================================
import type { ReactNode } from 'react';
import type { Bubble, BubbleShape as Shape, TailType, Vec } from '../core/types';

export const BUBBLE_OUTLINE = 3;

export const BUBBLE_SHAPES: { id: Shape; name: string; use: string }[] = [
  { id: 'ellipse', name: '楕円', use: '普通の会話' },
  { id: 'round', name: '角丸', use: '落ち着いた会話' },
  { id: 'jagged', name: 'ギザギザ', use: '叫び・怒り' },
  { id: 'rect', name: '四角', use: 'ナレーション・機械音声' },
  { id: 'cloud', name: '雲形', use: '心の声・思考' },
  { id: 'dotted', name: '点線', use: '小声・電話・遠くの声' },
  { id: 'wavy', name: '波線', use: '動揺・震え・弱い声' },
  { id: 'flash', name: 'フラッシュ', use: '緊張・葛藤・内面' },
  { id: 'uni', name: 'ウニフラッシュ', use: '激しい感情・強い葛藤' },
  { id: 'double', name: '二重線', use: '回想・特別な声・強調' },
  { id: 'electric', name: '稲妻', use: '電話・機械・テレビの声' },
];

export const TAIL_TYPES: { id: TailType; name: string; use: string }[] = [
  { id: 'normal', name: '通常', use: '話者の口元へ' },
  { id: 'bubbles', name: '泡', use: '心の声' },
  { id: 'none', name: 'なし', use: 'ナレーション' },
];

/** 吹き出しごとに決まった並びになる疑似乱数（形がチラつかないように） */
function rng(seedStr: string) {
  let s = 0;
  for (let i = 0; i < seedStr.length; i++) s = (s * 31 + seedStr.charCodeAt(i)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const f = (n: number) => n.toFixed(1);

function ellipsePoint(cx: number, cy: number, rx: number, ry: number, a: number): Vec {
  return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
}

function perimeter(rx: number, ry: number) {
  return Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
}

/** 形の輪郭パス（塗り・線の両方に使う）。flash/uni は中心の白い部分 */
function bodyPath(b: Bubble): string {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w / 2, ry = b.h / 2;
  const r = rng(b.id);
  switch (b.shape) {
    case 'round': {
      const k = Math.min(b.w, b.h) * 0.3;
      return `M ${f(b.x + k)} ${f(b.y)} H ${f(b.x + b.w - k)} Q ${f(b.x + b.w)} ${f(b.y)} ${f(b.x + b.w)} ${f(b.y + k)} V ${f(b.y + b.h - k)} Q ${f(b.x + b.w)} ${f(b.y + b.h)} ${f(b.x + b.w - k)} ${f(b.y + b.h)} H ${f(b.x + k)} Q ${f(b.x)} ${f(b.y + b.h)} ${f(b.x)} ${f(b.y + b.h - k)} V ${f(b.y + k)} Q ${f(b.x)} ${f(b.y)} ${f(b.x + k)} ${f(b.y)} Z`;
    }
    case 'rect':
      return `M ${f(b.x)} ${f(b.y)} H ${f(b.x + b.w)} V ${f(b.y + b.h)} H ${f(b.x)} Z`;
    case 'jagged': {
      const n = Math.round(Math.max(14, Math.min(40, perimeter(rx, ry) / 30)));
      const ps: string[] = [];
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2 + (r() - 0.5) * 0.08;
        const k = i % 2 === 0 ? 1 : 0.74 + r() * 0.06;
        const p = ellipsePoint(cx, cy, rx * k, ry * k, a);
        ps.push(`${f(p.x)},${f(p.y)}`);
      }
      return `M ${ps.join(' L ')} Z`;
    }
    case 'electric': {
      // 稲妻：小さなトゲがびっしり並ぶ（ギザギザより浅く細かい）
      const n = Math.round(Math.max(22, Math.min(70, perimeter(rx, ry) / 14)));
      const ps: string[] = [];
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2;
        const k = i % 2 === 0 ? 1 : 0.9;
        const p = ellipsePoint(cx, cy, rx * k, ry * k, a);
        ps.push(`${f(p.x)},${f(p.y)}`);
      }
      return `M ${ps.join(' L ')} Z`;
    }
    case 'sfx':
      return `M ${f(b.x)} ${f(b.y)} H ${f(b.x + b.w)} V ${f(b.y + b.h)} H ${f(b.x)} Z`;
    case 'wavy': {
      const n = Math.round(Math.max(12, perimeter(rx, ry) / 34));
      const ps: string[] = [];
      for (let i = 0; i <= 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        const k = 1 + 0.035 * Math.sin(a * n);
        const p = ellipsePoint(cx, cy, rx * k * 0.97, ry * k * 0.97, a);
        ps.push(`${f(p.x)},${f(p.y)}`);
      }
      return `M ${ps.join(' L ')} Z`;
    }
    case 'cloud':
      return ellipsePath(cx, cy, rx * 0.8, ry * 0.8);
    case 'flash':
    case 'uni':
      return ellipsePath(cx, cy, rx * 0.86, ry * 0.86);
    default:
      return ellipsePath(cx, cy, rx, ry);
  }
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number) {
  return `M ${f(cx - rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)} Z`;
}

/** 雲形のもこもこ（円の集まり） */
function cloudCircles(b: Bubble): { x: number; y: number; r: number }[] {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w / 2, ry = b.h / 2;
  const n = Math.round(Math.max(9, Math.min(22, perimeter(rx, ry) / 42)));
  const rr = rng(b.id);
  const base = (perimeter(rx * 0.8, ry * 0.8) / n) * 0.62;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const p = ellipsePoint(cx, cy, rx * 0.8, ry * 0.8, a);
    return { x: p.x, y: p.y, r: base * (0.92 + rr() * 0.2) };
  });
}

/** しっぽの三角形（根元は本体の内側に少し入れる） */
function tailPolygon(b: Bubble): Vec[] | null {
  if (b.tailType !== 'normal' || b.shape === 'sfx') return null;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const rx = b.w / 2, ry = b.h / 2;
  const a = Math.atan2((b.tail.y - cy) / ry, (b.tail.x - cx) / rx);
  const half = (Math.min(b.w, b.h) * 0.11) / Math.max(rx, ry) + 0.06;
  const k = b.shape === 'dotted' ? 1 : b.shape === 'jagged' ? 0.7 : b.shape === 'electric' ? 0.85 : b.shape === 'cloud' ? 0.78 : b.shape === 'flash' || b.shape === 'uni' ? 0.8 : 0.9;
  const p1 = ellipsePoint(cx, cy, rx * k, ry * k, a - half);
  const p2 = ellipsePoint(cx, cy, rx * k, ry * k, a + half);
  return [p1, b.tail, p2];
}

function tailBubbles(b: Bubble): { x: number; y: number; r: number }[] {
  if (b.tailType !== 'bubbles' || b.shape === 'sfx') return [];
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const rx = b.w / 2, ry = b.h / 2;
  const a = Math.atan2((b.tail.y - cy) / ry, (b.tail.x - cx) / rx);
  const edge = ellipsePoint(cx, cy, rx * 1.04, ry * 1.04, a);
  const m = Math.min(b.w, b.h);
  return [
    { t: 0.3, r: m * 0.07 },
    { t: 0.63, r: m * 0.05 },
    { t: 0.92, r: m * 0.034 },
  ].map(({ t, r }) => ({ x: edge.x + (b.tail.x - edge.x) * t, y: edge.y + (b.tail.y - edge.y) * t, r }));
}

/** フラッシュ／ウニフラッシュの外側の線 */
function radiating(b: Bubble): ReactNode {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w / 2, ry = b.h / 2;
  const r = rng(b.id + 'r');
  if (b.shape === 'flash') {
    const n = Math.round(perimeter(rx, ry) / 5);
    const d: string[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.02;
      const p1 = ellipsePoint(cx, cy, rx * 0.92, ry * 0.92, a);
      const k = 1.08 + r() * 0.28;
      const p2 = ellipsePoint(cx, cy, rx * k, ry * k, a);
      d.push(`M ${f(p1.x)} ${f(p1.y)} L ${f(p2.x)} ${f(p2.y)}`);
    }
    return <path d={d.join(' ')} stroke="#000" strokeWidth={1.4} fill="none" />;
  }
  // ウニフラッシュ：細い黒いトゲ
  const n = Math.round(perimeter(rx, ry) / 8);
  const d: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.03;
    const w = 0.018 + r() * 0.012;
    const b1 = ellipsePoint(cx, cy, rx * 0.9, ry * 0.9, a - w);
    const b2 = ellipsePoint(cx, cy, rx * 0.9, ry * 0.9, a + w);
    const k = 1.12 + r() * 0.4;
    const tip = ellipsePoint(cx, cy, rx * k, ry * k, a);
    d.push(`M ${f(b1.x)} ${f(b1.y)} L ${f(tip.x)} ${f(tip.y)} L ${f(b2.x)} ${f(b2.y)} Z`);
  }
  return <path d={d.join(' ')} fill="#000" stroke="none" />;
}

/**
 * 吹き出し。左右反転のときは形全体を鏡写しにする。
 * しっぽの先は保存された位置（反転時にすでに反対側へ移動済み）に出るよう、鏡写しの前の座標に直して描く。
 */
export function BubbleShape({ b }: { b: Bubble }) {
  if (!b.flipX) return <BubbleBody b={b} />;
  const cx = b.x + b.w / 2;
  const mirrored: Bubble = { ...b, flipX: false, tail: { x: 2 * cx - b.tail.x, y: b.tail.y } };
  return (
    <g transform={`translate(${2 * cx} 0) scale(-1 1)`}>
      <BubbleBody b={mirrored} />
    </g>
  );
}

function BubbleBody({ b }: { b: Bubble }) {
  const sw = BUBBLE_OUTLINE;
  const body = bodyPath(b);
  const tail = tailPolygon(b);
  const tailD = tail ? `M ${tail.map((p) => `${f(p.x)} ${f(p.y)}`).join(' L ')} Z` : '';
  const bubbles = tailBubbles(b);
  const circles = b.shape === 'cloud' ? cloudCircles(b) : [];

  const bubbleDots = bubbles.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill="#fff" stroke="#000" strokeWidth={sw} />);

  // 擬音の置き場所：薄い点線の四角だけ（中の言葉は画像に描かない。補助情報シートに書く）
  if (b.shape === 'sfx') {
    return <path d={body} fill="none" stroke="#8a8a8a" strokeWidth={1.6} strokeDasharray="9 7" />;
  }

  if (b.shape === 'dotted') {
    const dash = `${sw * 2.2} ${sw * 2.2}`;
    return (
      <g>
        <path d={body} fill="#fff" stroke="#000" strokeWidth={sw} strokeDasharray={dash} />
        {tail && (
          <>
            <path d={tailD} fill="#fff" stroke="none" />
            <path d={`M ${tail.map((p) => `${f(p.x)} ${f(p.y)}`).join(' L ')}`} fill="none" stroke="#000" strokeWidth={sw} strokeDasharray={dash} />
          </>
        )}
        {bubbleDots}
      </g>
    );
  }

  if (b.shape === 'flash' || b.shape === 'uni') {
    return (
      <g>
        {tail && <path d={tailD} fill="none" stroke="#000" strokeWidth={sw * 2} strokeLinejoin="round" />}
        {radiating(b)}
        <path d={body} fill="#fff" stroke="none" />
        {tail && <path d={tailD} fill="#fff" stroke="none" />}
        {bubbleDots}
      </g>
    );
  }

  // 実線の形：太い黒線で全体を描き、その上を白で塗る → 本体としっぽが一体の輪郭になる
  return (
    <g>
      <g stroke="#000" strokeWidth={sw * 2} strokeLinejoin={b.shape === 'jagged' || b.shape === 'rect' ? 'miter' : 'round'} fill="#000">
        <path d={body} />
        {circles.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} />)}
        {tail && <path d={tailD} />}
      </g>
      <g fill="#fff" stroke="none">
        <path d={body} />
        {circles.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} />)}
        {tail && <path d={tailD} />}
      </g>
      {b.shape === 'double' && (
        <path d={ellipsePath(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 - sw * 2.6, b.h / 2 - sw * 2.6)} fill="none" stroke="#000" strokeWidth={sw * 0.8} />
      )}
      {bubbleDots}
    </g>
  );
}

/** つなげた2つの吹き出しの「首」（中心どうしを結ぶ帯）。幅は小さい方の吹き出しに合わせる */
function neckPolygon(a: Bubble, b: Bubble): string {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const len = Math.hypot(bc.x - ac.x, bc.y - ac.y) || 1;
  const hw = Math.min(a.w, a.h, b.w, b.h) * 0.2;
  const nx = (-(bc.y - ac.y) / len) * hw, ny = ((bc.x - ac.x) / len) * hw;
  return [
    { x: ac.x + nx, y: ac.y + ny }, { x: bc.x + nx, y: bc.y + ny }, { x: bc.x - nx, y: bc.y - ny }, { x: ac.x - nx, y: ac.y - ny },
  ].map((p) => `${f(p.x)},${f(p.y)}`).join(' ');
}

/**
 * つなげた吹き出し（連結）。首の黒い縁 → 2つの吹き出し → 首の白で、つなぎ目の線を消す。
 */
export function LinkedBubbles({ a, b }: { a: Bubble; b: Bubble }) {
  const neck = neckPolygon(a, b);
  return (
    <g>
      <polygon points={neck} fill="#000" stroke="#000" strokeWidth={BUBBLE_OUTLINE * 2} strokeLinejoin="round" />
      <BubbleShape b={a} />
      <BubbleShape b={b} />
      <polygon points={neck} fill="#fff" stroke="none" />
    </g>
  );
}

/** つなげられる形か（点線・フラッシュ・擬音はつながない） */
export function canLink(b: Bubble) {
  return !['dotted', 'flash', 'uni', 'sfx'].includes(b.shape);
}
