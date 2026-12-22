import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { bbox } from '../geometry';
import { bubblesInReadingOrder, spreads } from '../kenpin';
import { addBubble, addPage, createProject, updateBubble } from '../ops';

describe('検品の見え方', () => {
  it('見開きの組み方', () => {
    let d = createProject('t');
    d = produce(d, (x) => {
      addPage(x, '9:16', 't4-v');
      addPage(x, '9:16', 't4-v');
    });
    const [p1, p2, p3] = d.pageOrder;
    expect(spreads(d, 'sns')).toEqual([]);
    expect(spreads(d, 'book-right')).toEqual([{ right: p1, left: p2 }, { right: p3, left: null }]);
    expect(spreads(d, 'book-left')).toEqual([{ right: null, left: p1 }, { right: p2, left: p3 }]);
  });

  it('吹き出しは、上が先・同じ高さなら右が先の順に並ぶ', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const top = d.pages[pg].panelIds[0];
    const r = bbox(d.panels[top].points);
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    let left = '', right = '';
    d = produce(d, (x) => {
      left = addBubble(x, pg, c);
      right = addBubble(x, pg, c);
      updateBubble(x, left, { x: c.x - 300, y: c.y - 60, w: 160, h: 100 });
      updateBubble(x, right, { x: c.x + 100, y: c.y - 60, w: 160, h: 100 });
    });
    expect(bubblesInReadingOrder(d, top).map((b) => b.id)).toEqual([right, left]);
  });
});
