import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { ASPECTS } from '../constants';
import { rectPoints } from '../geometry';
import { panelLabels, readingOrder } from '../labels';
import { applyTemplate, changeAspect, createProject } from '../ops';
import { TEMPLATES } from '../templates';
import type { Panel } from '../types';

// 以前の読み順（段の中は右→左）：ふつうのコマ割りでは変わらないことを確かめる
function oldOrder(panels: Panel[]) {
  const items = panels.map((p) => {
    const xs = p.points.map((q) => q.x), ys = p.points.map((q) => q.y);
    return { id: p.id, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  });
  const sorted = [...items].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const rows: (typeof items)[] = [];
  for (const it of sorted) {
    const row = rows.find((r) => r.some((o) => Math.min(o.y + o.h, it.y + it.h) - Math.max(o.y, it.y) > 0.5 * Math.min(o.h, it.h)));
    if (row) row.push(it);
    else rows.push([it]);
  }
  return rows.flatMap((r) => r.sort((a, b) => b.x + b.w / 2 - (a.x + a.w / 2)).map((i) => i.id));
}

describe('コマの読み順と名前', () => {
  it('テンプレートのコマ割りでは、読み順が以前と同じ', () => {
    for (const a of ASPECTS)
      for (const t of TEMPLATES.filter((x) => x.group === 'basic')) {
        let d = createProject('t');
        const pg = d.pageOrder[0];
        d = produce(d, (x) => { changeAspect(x, pg, a.id); applyTemplate(x, pg, t.id); });
        const ps = d.pages[pg].panelIds.map((id) => d.panels[id]);
        expect(readingOrder(ps), `${a.id} ${t.id}`).toEqual(oldOrder(ps));
      }
  });

  it('右の列が上下に分かれる段：右の列を読み切ってから左の大ゴマへ', () => {
    const mk = (id: string, x: number, y: number, w: number, h: number): Panel => ({ id, pageId: 'p', points: rectPoints({ x, y, w, h }), memberIds: [], allowOverflow: false, locked: false, textName: '' });
    const ps = [
      mk('topR', 508, 40, 452, 420), mk('topL', 40, 40, 454, 420),
      mk('books', 532, 478, 428, 214), mk('phone', 754, 706, 206, 228), mk('mouth', 532, 706, 208, 228), mk('tab', 40, 478, 478, 456),
      mk('cafe', 40, 952, 920, 422),
    ];
    expect(readingOrder(ps)).toEqual(['topR', 'topL', 'books', 'phone', 'mouth', 'tab', 'cafe']);
    const l = panelLabels(ps);
    expect([...ps].map((p) => l.get(p.id))).toEqual([
      '右上コマ', '左上コマ', '中段右上コマ', '中段右下の右コマ', '中段右下の左コマ', '中段左コマ', '下段の横長大ゴマ',
    ]);
  });
});
