// ============================================================
// ページの「絵」の部分（白い紙・コマ枠・人物・吹き出し）を描く。
// 編集画面・サムネイル・（第3段階の）PNG書き出しで同じ描画を使い、ずれを防ぐ。
// 選択枠・ガイド・セリフ文字・人物IDなど編集専用の表示はここには入れない（編集画面側で上に重ねる）。
// ============================================================
import { useId } from 'react';
import { insetPolygon, pointsToSvg } from '../core/geometry';
import type { Page, ProjectDoc } from '../core/types';
import { BubbleShape } from './BubbleShape';
import { FigureShape } from './FigureShape';
import { PartShape } from './PartShape';

export const FRAME_STROKE = 5; // コマ枠線の太さ（ページ単位）

/**
 * 所属するコマの「はみ出し許可」がオフなら、人物・パーツ・吹き出しをコマの形で切り取る。
 * 切り取りは枠線の内側まで（枠線は隠さない）。はみ出し許可がオンのコマ、所属なしの要素は切り取らない。
 */
export function PageArt({ doc, page, only }: { doc: ProjectDoc; page: Page; /** コマ1つだけ描く（コマごとのPNG用） */ only?: string }) {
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
  const wrap = (id: string, panelId: string | null, node: React.ReactNode) => {
    const c = clipOf(panelId);
    return c ? <g key={id} clipPath={c}>{node}</g> : <g key={id}>{node}</g>;
  };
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
      </defs>
      {!only && <rect x={0} y={0} width={page.width} height={page.height} fill="#fff" />}
      {panelIds.map((id) => {
        const p = doc.panels[id];
        if (!p) return null;
        return (
          <polygon
            key={id}
            points={pointsToSvg(p.points)}
            fill="#fff"
            stroke="#000"
            strokeWidth={FRAME_STROKE}
            strokeLinejoin="miter"
          />
        );
      })}
      {layer.map((id) => {
        const fig = doc.figures[id];
        if (fig) return wrap(id, fig.panelId, <FigureShape fig={fig} />);
        const b = doc.bubbles[id];
        if (b) return wrap(id, b.panelId, <BubbleShape b={b} />);
        const pt = doc.parts[id];
        if (pt) return wrap(id, pt.panelId, <PartShape p={pt} />);
        return null;
      })}
    </g>
  );
}

/** サムネイル（一覧用） */
export function PageThumb({ doc, page, className }: { doc: ProjectDoc; page: Page; className?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${page.width} ${page.height}`} preserveAspectRatio="xMidYMid meet">
      <PageArt doc={doc} page={page} />
    </svg>
  );
}
