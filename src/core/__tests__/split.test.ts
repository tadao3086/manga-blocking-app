// コマの分割（1.19.0）
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { bbox } from '../geometry';
import { addBubble, addFigure, applyTemplate, createProject, placeTarget, setLocked } from '../ops';
import { splitPanel } from '../panelOps';

function onePanel() {
  let d = createProject('テスト作品');
  const pg = d.pageOrder[0];
  d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
  const big = d.pages[pg].panelIds[0];
  return { d, pg, big };
}

describe('コマの分割', () => {
  it('左右に分けると、元のコマが右・新しいコマが左になり、すき間があく', () => {
    const { d, pg, big } = onePanel();
    const before = bbox(d.panels[big].points);
    let nid: string | null = null;
    const d2 = produce(d, (x) => {
      nid = splitPanel(x, big, 'lr');
    });
    expect(nid).toBeTruthy();
    const R = bbox(d2.panels[big].points), L = bbox(d2.panels[nid!].points);
    expect(R.x).toBeGreaterThan(L.x);
    expect(L.x).toBeCloseTo(before.x, 3);
    expect(R.x + R.w).toBeCloseTo(before.x + before.w, 3);
    expect(R.x - (L.x + L.w)).toBeGreaterThan(5); // すき間
    expect(L.h).toBeCloseTo(before.h, 3);
    // 読む順のために、新しいコマは元のコマのすぐあと
    const ids = d2.pages[pg].panelIds;
    expect(ids.indexOf(nid!)).toBe(ids.indexOf(big) + 1);
  });

  it('上下に分けると、元のコマが上・新しいコマが下になる', () => {
    const { d, big } = onePanel();
    let nid: string | null = null;
    const d2 = produce(d, (x) => {
      nid = splitPanel(x, big, 'tb');
    });
    const T = bbox(d2.panels[big].points), B = bbox(d2.panels[nid!].points);
    expect(B.y).toBeGreaterThan(T.y + T.h);
  });

  it('中の人物・吹き出しは、位置で分かれた先のコマに入る', () => {
    const { d, pg, big } = onePanel();
    const P = bbox(d.panels[big].points);
    let left = '', right = '';
    let d2 = produce(d, (x) => {
      right = addBubble(x, pg, { x: P.x + P.w * 0.8, y: P.y + P.h * 0.5 });
      left = addFigure(x, pg, { x: P.x + P.w * 0.2, y: P.y + P.h * 0.5 }, null);
    });
    expect(d2.bubbles[right].panelId).toBe(big);
    let nid: string | null = null;
    d2 = produce(d2, (x) => {
      nid = splitPanel(x, big, 'lr');
    });
    expect(d2.bubbles[right].panelId).toBe(big);
    expect(d2.figures[left].panelId).toBe(nid);
    expect(d2.panels[nid!].memberIds).toContain(left);
    expect(d2.panels[big].memberIds).not.toContain(left);
  });

  it('ロック中のコマは分けない', () => {
    const { d, big } = onePanel();
    let nid: string | null = 'x';
    const d2 = produce(produce(d, (x) => setLocked(x, big, true)), (x) => {
      nid = splitPanel(x, big, 'lr');
    });
    expect(nid).toBeNull();
    expect(d2.pages[d2.pageOrder[0]].panelIds.length).toBe(d.pages[d.pageOrder[0]].panelIds.length);
  });

  it('小さすぎるコマは分けない', () => {
    const { d, big } = onePanel();
    const d1 = produce(d, (x) => {
      const p = x.panels[big];
      p.points = [{ x: 100, y: 100 }, { x: 130, y: 100 }, { x: 130, y: 300 }, { x: 100, y: 300 }];
    });
    let nid: string | null = 'x';
    produce(d1, (x) => {
      nid = splitPanel(x, big, 'lr');
    });
    expect(nid).toBeNull();
  });

  it('新しく置く素材の入れる先：画面のまん中にあるコマ', () => {
    const { d, pg, big } = onePanel();
    const P = bbox(d.panels[big].points);
    expect(placeTarget(d, pg, { x: P.x + P.w / 2, y: P.y + P.h / 2 })).toBe(big);
  });
});
