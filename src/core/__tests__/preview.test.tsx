// 見た目確認用：全ポーズ×向き、全吹き出しをSVGに書き出す（PREVIEW=1 のときだけ）
import { writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { it } from 'vitest';
import { jointsFor, POSES, VIEWS } from '../poses';
import type { Bubble, Figure } from '../types';
import { FigureShape } from '../../render/FigureShape';
import { BUBBLE_SHAPES, BubbleShape, TAIL_TYPES } from '../../render/BubbleShape';
import { PartShape } from '../../render/PartShape';
import { PART_KINDS } from '../partModel';
import { FRAMINGS } from '../figureModel';

it.runIf(process.env.PREVIEW === '1')('preview', () => {
  const cell = 150;
  const figs: Figure[] = [];
  POSES.forEach((p, r) => {
    VIEWS.forEach((v, c) => {
      const view = p.view && c === 0 ? p.view : v.id;
      figs.push({ id: `${p.id}-${v.id}`, pageId: '', characterId: null, panelId: null, x: 120 + c * cell, y: 90 + r * cell, scale: 0.36, rotation: 0, flipX: false, view, framing: 'full', pose: { preset: p.id, joints: jointsFor(p.id, view) }, locked: false });
    });
  });
  const labels = POSES.map((p, r) => `<text x="4" y="${90 + r * cell}" font-size="13">${p.name}</text>`).join('');
  const svg = renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" width={120 + 5 * cell} height={POSES.length * cell + 40} style={{ background: '#fff' }}>{figs.map((f) => <FigureShape key={f.id} fig={f} />)}</svg>);
  writeFileSync('/home/claude/preview/poses.svg', svg.replace('</svg>', labels + '</svg>'));

  const bs: Bubble[] = [];
  BUBBLE_SHAPES.forEach((s, i) => {
    TAIL_TYPES.forEach((t, j) => {
      const x = 30 + j * 230, y = 30 + i * 260;
      bs.push({ id: `b${i}${j}`, pageId: '', panelId: null, shape: s.id, x, y, w: 130, h: 180, tail: { x: x + 150, y: y + 230 }, tailType: t.id, flipX: i % 2 === 1, speakerId: null, text: '', locked: false });
    });
  });
  const parts = PART_KINDS.map((k, i) => <PartShape key={k.id} p={{ id: k.id, pageId: '', panelId: null, characterId: null, kind: k.id, x: 90 + (i % 5) * 170, y: 90 + Math.floor(i / 5) * 170, scale: 1, rotation: 0, flipX: false, locked: false }} />);
  const frames = FRAMINGS.map((fr, i) => {
    const f: Figure = { id: 'fr' + fr.id, pageId: '', characterId: null, panelId: null, x: 120 + i * 200, y: 680, scale: 0.6, rotation: 0, flipX: false, view: 'front3q', framing: fr.id, pose: { preset: 'point', joints: jointsFor('point', 'front3q') }, locked: false };
    return <FigureShape key={fr.id} fig={f} />;
  });
  writeFileSync('/home/claude/preview/parts.svg', renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" width={880} height={820}>{parts}{frames}</svg>));
  writeFileSync('/home/claude/preview/bubbles.svg', renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" width={720} height={9 * 260 + 40} style={{ background: '#fff' }}>{bs.map((b) => <BubbleShape key={b.id} b={b} />)}</svg>));
});
