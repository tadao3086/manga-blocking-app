import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { ASPECTS } from '../constants';
import { bbox, polygonArea } from '../geometry';
import { panelLabels, readingOrder } from '../labels';
import { pageNotes } from '../notes';
import { applyTemplate, changeAspect, createProject, setPanelBg, setPanelFrame } from '../ops';
import { TEMPLATE_GROUPS, TEMPLATES, templateById } from '../templates';

describe('コマ割りの型（1.35.0）', () => {
  it('どの型も、どの比率でも、ページの中に決まった数のコマができる', () => {
    for (const a of ASPECTS)
      for (const t of TEMPLATES) {
        let d = createProject('t');
        const pg = d.pageOrder[0];
        d = produce(d, (x) => { changeAspect(x, pg, a.id); applyTemplate(x, pg, t.id); });
        const page = d.pages[pg];
        const ps = page.panelIds.map((id) => d.panels[id]);
        expect(ps.length, `${a.id} ${t.id}`).toBe(t.count);
        for (const p of ps) {
          expect(p.points.length).toBe(4);
          for (const v of p.points) {
            expect(Number.isFinite(v.x) && Number.isFinite(v.y)).toBe(true);
            expect(v.x).toBeGreaterThanOrEqual(0);
            expect(v.x).toBeLessThanOrEqual(page.width);
            expect(v.y).toBeGreaterThanOrEqual(0);
            expect(v.y).toBeLessThanOrEqual(page.height);
          }
          expect(polygonArea(p.points), `${t.id} のコマが小さすぎる`).toBeGreaterThan(page.width * page.height * 0.008);
        }
        expect(readingOrder(ps).length).toBe(ps.length);
        expect(panelLabels(ps).size).toBe(ps.length);
      }
  });

  it('目的のタブはどれも型を持つ', () => {
    for (const g of TEMPLATE_GROUPS) expect(TEMPLATES.some((t) => t.group === g.id), g.id).toBe(true);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });

  it('型に付いた枠なし・背景・ぶち抜きが、コマに入る', () => {
    const pick = (tid: string) => {
      let d = createProject('t');
      const pg = d.pageOrder[0];
      d = produce(d, (x) => applyTemplate(x, pg, tid));
      return d.pages[pg].panelIds.map((id) => d.panels[id]);
    };
    expect(pick('m-noframe').some((p) => p.frame === 'none')).toBe(true);
    expect(pick('c-speed').some((p) => p.bg === 'speed')).toBe(true);
    expect(pick('c-beta').some((p) => p.bg === 'beta')).toBe(true);
    expect(pick('c-butinuki').some((p) => p.allowOverflow)).toBe(true);
    expect(pick('t4-grid').every((p) => !p.bg && !p.frame && !p.allowOverflow)).toBe(true);
  });

  it('斜めの型は、区切りが本当に傾いている', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 'a-slant2'));
    const top = d.pages[pg].panelIds.map((id) => d.panels[id]).filter((p) => bbox(p.points).y < 300);
    expect(top.some((p) => Math.abs(p.points[1].x - p.points[2].x) > 10)).toBe(true);
    expect(templateById('a-slant2').group).toBe('action');
  });

  it('背景と枠なしは、補助情報シートに書かれる', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => {
      applyTemplate(x, pg, 't2-v');
      const [a, b] = x.pages[pg].panelIds;
      setPanelBg(x, a, 'speed');
      setPanelFrame(x, b, true);
    });
    const text = pageNotes(d, pg);
    expect(text).toContain('・背景：集中線');
    expect(text).toContain('・枠：なし');
    d = produce(d, (x) => {
      const [a, b] = x.pages[pg].panelIds;
      setPanelBg(x, a, null);
      setPanelFrame(x, b, false);
    });
    expect(pageNotes(d, pg)).not.toContain('・背景：');
  });
});
