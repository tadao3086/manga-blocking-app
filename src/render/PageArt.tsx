// ============================================================
// ページの「絵」の部分（白い紙・コマ枠・人物・吹き出し）を描く。
// 編集画面・サムネイル・（第3段階の）PNG書き出しで同じ描画を使い、ずれを防ぐ。
// 選択枠・ガイド・セリフ文字・人物IDなど編集専用の表示はここには入れない（編集画面側で上に重ねる）。
// ============================================================
import { useId } from 'react';
import { bbox, centroid, insetPolygon, pointsToSvg } from '../core/geometry';
import type { Page, PanelBg, ProjectDoc, Vec } from '../core/types';
import { BubbleShape, canLink, LinkedBubbles } from './BubbleShape';
import { FigureShape } from './FigureShape';
import { PartShape } from './PartShape';
import { PaperContext } from './paper';

export const FRAME_STROKE = 5; // コマ枠線の太さ（ページ単位）

/**
 * 所属するコマの「はみ出し許可」がオフなら、人物・パーツ・吹き出しをコマの形で切り取る。
 * 切り取りは枠線の内側まで（枠線は隠さない）。はみ出し許可がオンのコマ、所属なしの要素は切り取らない。
 * 1.35.0〜：コマの背景（白場・グラデ・ベタ・集中線・柄トーン・シルエット）と枠なしを描く。
 * guides：編集画面・サムネイル用。枠なしのコマを薄い点線で見せる（PNGには入れない）。
 */
export function PageArt({ doc, page, only, guides, noBubbles }: { doc: ProjectDoc; page: Page; /** コマ1つだけ描く（コマごとのPNG用） */ only?: string; guides?: boolean; /** 吹き出しを描かない（点検の「絵だけで見る」） */ noBubbles?: boolean }) {
  const panelIds = only ? page.panelIds.filter((id) => id === only) : page.panelIds;
  const members = only ? new Set(doc.panels[only]?.memberIds ?? []) : null;
  const layer = members ? page.layerOrder.filter((id) => members.has(id)) : page.layerOrder;
  const uid = useId().replace(/:/g, '_');
  const clipOf = (panelId: string | null) => {
    if (!panelId) return null;
    const p = doc.panels[panelId];
    if (!p || p.allowOverflow || p.pageId !== page.id) return null;
    return `url(#pc${uid}${panelId})`;
  };
  const silhouetteOf = (panelId: string | null) => !!(panelId && doc.panels[panelId]?.bg === 'silhouette' && doc.panels[panelId].pageId === page.id);
  const wrap = (id: string, panelId: string | null, node: React.ReactNode, silhouette = false) => {
    const c = clipOf(panelId);
    const inner = silhouette ? <PaperContext.Provider value="#111">{node}</PaperContext.Provider> : node;
    return c ? <g key={id} clipPath={c}>{inner}</g> : <g key={id}>{inner}</g>;
  };
  const bgPanels = panelIds.filter((id) => doc.panels[id]?.bg);
  // つなげた吹き出し（1.36.0）：つなぐ側の順番で2つまとめて描き、相手は単独では描かない
  const linkOf = (id: string) => {
    const b = doc.bubbles[id];
    const to = b?.linkTo ? doc.bubbles[b.linkTo] : null;
    return b && to && to.pageId === b.pageId && canLink(b) && canLink(to) && (!members || members.has(to.id)) ? to : null;
  };
  const linkedTargets = new Set(layer.map((id) => linkOf(id)?.id).filter((x): x is string => !!x));
  return (
    <g>
      <defs>
        {panelIds.map((id) => {
          const p = doc.panels[id];
          if (!p || p.allowOverflow) return null;
          return (
            <clipPath key={id} id={`pc${uid}${id}`}>
              <polygon points={pointsToSvg(insetPolygon(p.points, FRAME_STROKE / 2))} />
            </clipPath>
          );
        })}
        {bgPanels.map((id) => (
          <clipPath key={`b${id}`} id={`pb${uid}${id}`}>
            <polygon points={pointsToSvg(doc.panels[id].points)} />
          </clipPath>
        ))}
        {bgPanels.some((id) => doc.panels[id].bg === 'gradient') && (
          <linearGradient id={`gr${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8a8a8a" />
            <stop offset="1" stopColor="#ffffff" />
          </linearGradient>
        )}
        {bgPanels.some((id) => doc.panels[id].bg === 'tone') && (
          <pattern id={`tn${uid}`} width={10} height={10} patternUnits="userSpaceOnUse">
            <circle cx={5} cy={5} r={1.7} fill="#777" />
          </pattern>
        )}
      </defs>
      {!only && <rect x={0} y={0} width={page.width} height={page.height} fill="#fff" />}
      {panelIds.map((id) => {
        const p = doc.panels[id];
        if (!p) return null;
        return (
          <g key={id}>
            <PanelBackground points={p.points} bg={p.bg} clip={`url(#pb${uid}${id})`} gradient={`url(#gr${uid})`} tone={`url(#tn${uid})`} seed={id} />
            {p.frame !== 'none' ? (
              <polygon points={pointsToSvg(p.points)} fill="none" stroke="#000" strokeWidth={FRAME_STROKE} strokeLinejoin="miter" />
            ) : guides ? (
              <polygon points={pointsToSvg(p.points)} fill="none" stroke="#9a9a9a" strokeWidth={2} strokeDasharray="12 9" />
            ) : null}
          </g>
        );
      })}
      {layer.map((id) => {
        const fig = doc.figures[id];
        if (fig) return wrap(id, fig.panelId, <FigureShape fig={fig} />, silhouetteOf(fig.panelId));
        const b = doc.bubbles[id];
        if (b) {
          if (noBubbles) return null;
          if (linkedTargets.has(id) && !linkOf(id)) return null;
          const to = linkOf(id);
          const free = b.overflow || b.offscreen || (to && (to.overflow || to.offscreen));
          return wrap(id, free ? null : b.panelId, to ? <LinkedBubbles a={b} b={to} /> : <BubbleShape b={b} />);
        }
        const pt = doc.parts[id];
        if (pt) return wrap(id, pt.panelId, <PartShape p={pt} />, silhouetteOf(pt.panelId));
        return null;
      })}
    </g>
  );
}

/** コマの地（白）と背景の演出 */
function PanelBackground({ points, bg, clip, gradient, tone, seed }: { points: Vec[]; bg?: PanelBg; clip: string; gradient: string; tone: string; seed: string }) {
  const pts = pointsToSvg(points);
  const fill = bg === 'beta' ? '#111' : bg === 'gradient' ? gradient : bg === 'tone' ? tone : '#fff';
  if (bg !== 'speed') {
    return (
      <g>
        {bg === 'tone' && <polygon points={pts} fill="#fff" />}
        <polygon points={pts} fill={fill} />
      </g>
    );
  }
  // 集中線：コマの中心に向かう放射状の線（中心は空ける）。線の長さ・太さは決まった並びで少しずつ変える
  const b = bbox(points);
  const c = centroid(points);
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const far = Math.hypot(b.w, b.h);
  const lines: React.ReactNode[] = [];
  const n = 90;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.04;
    const r0 = 0.36 + rnd() * 0.12;
    const x1 = c.x + Math.cos(a) * b.w * r0, y1 = c.y + Math.sin(a) * b.h * r0;
    const w = 1.2 + rnd() * 3.2;
    const x2 = c.x + Math.cos(a) * far, y2 = c.y + Math.sin(a) * far;
    // 外側が太く、中心側が細いくさび形
    const nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
    lines.push(<polygon key={i} points={`${x1.toFixed(1)},${y1.toFixed(1)} ${(x2 + nx).toFixed(1)},${(y2 + ny).toFixed(1)} ${(x2 - nx).toFixed(1)},${(y2 - ny).toFixed(1)}`} fill="#222" />);
  }
  return (
    <g>
      <polygon points={pts} fill="#fff" />
      <g clipPath={clip}>{lines}</g>
    </g>
  );
}

/** サムネイル（一覧用） */
export function PageThumb({ doc, page, className, noBubbles }: { doc: ProjectDoc; page: Page; className?: string; noBubbles?: boolean }) {
  return (
    <svg className={className} viewBox={`0 0 ${page.width} ${page.height}`} preserveAspectRatio="xMidYMid meet">
      <PageArt doc={doc} page={page} guides noBubbles={noBubbles} />
    </svg>
  );
}
