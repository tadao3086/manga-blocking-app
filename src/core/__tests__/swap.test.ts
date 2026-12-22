import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { addBubble, addFigure, addPage, applyTemplate, createProject, linkBubble, panelCenter } from '../ops';
import { canSwapPanels, swapPanels } from '../panelOps';
import { bbox } from '../geometry';

/** 2ページの作品：P1は4段、P2は1コマ（作業用） */
function setup() {
  let d = createProject('t');
  const p1 = d.pageOrder[0];
  d = produce(d, (x) => applyTemplate(x, p1, 't4-v'));
  let p2 = '';
  d = produce(d, (x) => {
    p2 = addPage(x, x.pages[p1].aspectId, 't1');
  });
  return { d, p1, p2 };
}

describe('コマの差し替え（1.29.0）', () => {
  it('別のページのコマと中身を入れ替え、入る先の枠に収まる大きさになる', () => {
    let { d, p1, p2 } = setup();
    const a = d.pages[p1].panelIds[1];
    const b = d.pages[p2].panelIds[0];
    let figA = '', figB = '', bubB = '';
    d = produce(d, (x) => {
      figA = addFigure(x, p1, panelCenter(x.panels[a]), null);
      figB = addFigure(x, p2, panelCenter(x.panels[b]), null);
      bubB = addBubble(x, p2, panelCenter(x.panels[b]));
    });
    const scaleB = d.figures[figB].scale, scaleA = d.figures[figA].scale;
    const boxA = bbox(d.panels[a].points), boxB = bbox(d.panels[b].points);
    const k = Math.min(boxA.w / boxB.w, boxA.h / boxB.h);
    const pointsA = JSON.stringify(d.panels[a].points);
    d = produce(d, (x) => void swapPanels(x, a, b));
    // 枠はそのまま
    expect(JSON.stringify(d.panels[a].points)).toBe(pointsA);
    // P2の中身がP1のコマへ
    expect([...d.panels[a].memberIds].sort()).toEqual([figB, bubB].sort());
    expect(d.figures[figB].pageId).toBe(p1);
    expect(d.figures[figB].panelId).toBe(a);
    expect(d.figures[figB].scale).toBeCloseTo(scaleB * k, 5);
    expect(d.pages[p1].layerOrder).toContain(figB);
    expect(d.pages[p1].layerOrder).toContain(bubB);
    expect(d.pages[p2].layerOrder).not.toContain(figB);
    // 人物は吹き出しより奥
    expect(d.pages[p1].layerOrder.indexOf(figB)).toBeLessThan(d.pages[p1].layerOrder.indexOf(bubB));
    // 元の中身は捨てずに、P2のコマへ
    expect(d.panels[b].memberIds).toEqual([figA]);
    expect(d.figures[figA].pageId).toBe(p2);
    expect(d.figures[figA].scale).toBeCloseTo(scaleA * Math.min(boxB.w / boxA.w, boxB.h / boxA.h), 5);
    // 中身はコマの中に入っている
    const c = d.figures[figB];
    const nb = bbox(d.panels[a].points);
    expect(c.x).toBeGreaterThanOrEqual(nb.x);
    expect(c.x).toBeLessThanOrEqual(nb.x + nb.w);
  });
  it('吹き出しの大きさとしっぽも一緒に縮む', () => {
    let { d, p1, p2 } = setup();
    const a = d.pages[p1].panelIds[0];
    const b = d.pages[p2].panelIds[0];
    let bub = '';
    d = produce(d, (x) => {
      bub = addBubble(x, p2, panelCenter(x.panels[b]));
    });
    const before = { ...d.bubbles[bub], tail: { ...d.bubbles[bub].tail } };
    const boxA = bbox(d.panels[a].points), boxB = bbox(d.panels[b].points);
    const k = Math.min(boxA.w / boxB.w, boxA.h / boxB.h);
    d = produce(d, (x) => void swapPanels(x, a, b));
    const after = d.bubbles[bub];
    expect(after.w).toBeCloseTo(before.w * k, 5);
    expect(after.h).toBeCloseTo(before.h * k, 5);
    const dTail = Math.hypot(after.tail.x - after.x, after.tail.y - after.y);
    const dTail0 = Math.hypot(before.tail.x - before.x, before.tail.y - before.y);
    expect(dTail).toBeCloseTo(dTail0 * k, 5);
  });
  it('カメラ・背景・メモも入れ替わり、もう一度差し替えると元のコマへ戻る', () => {
    let { d, p1, p2 } = setup();
    const a = d.pages[p1].panelIds[0];
    const b = d.pages[p2].panelIds[0];
    d = produce(d, (x) => {
      addFigure(x, p1, panelCenter(x.panels[a]), null);
      x.panels[b].camera = 'high';
      x.panels[b].bg = 'speed';
      x.panels[b].textName = '新しいコマ';
    });
    const snap = JSON.stringify(d);
    d = produce(d, (x) => void swapPanels(x, a, b));
    expect(d.panels[a].camera).toBe('high');
    expect(d.panels[a].bg).toBe('speed');
    expect(d.panels[a].textName).toBe('新しいコマ');
    expect(d.panels[b].camera).toBeUndefined();
    d = produce(d, (x) => void swapPanels(x, a, b));
    const back = JSON.parse(snap);
    for (const id of Object.keys(back.figures)) {
      // 枠の縦横比がちがうと大きさは少し変わるが、元のコマ・ページへ戻る
      expect(d.figures[id].pageId).toBe(back.figures[id].pageId);
      expect(d.figures[id].panelId).toBe(back.figures[id].panelId);
    }
    expect(d.panels[b].camera).toBe('high');
  });
  it('別のページに分かれた吹き出しのつなぎは外す', () => {
    let { d, p1, p2 } = setup();
    const a = d.pages[p1].panelIds[0];
    const keep = d.pages[p1].panelIds[1];
    const b = d.pages[p2].panelIds[0];
    let b1 = '', b2 = '';
    d = produce(d, (x) => {
      b1 = addBubble(x, p1, panelCenter(x.panels[a]));
      b2 = addBubble(x, p1, panelCenter(x.panels[keep]));
      linkBubble(x, b2, b1);
    });
    expect(d.bubbles[b2].linkTo).toBe(b1);
    d = produce(d, (x) => void swapPanels(x, a, b));
    expect(d.bubbles[b1].pageId).toBe(p2);
    expect(d.bubbles[b2].linkTo).toBeUndefined();
  });
  it('同じコマ・ロック中のコマとは差し替えない', () => {
    let { d, p1, p2 } = setup();
    const a = d.pages[p1].panelIds[0];
    const b = d.pages[p2].panelIds[0];
    expect(canSwapPanels(d, a, a)).toBe(false);
    d = produce(d, (x) => void (x.panels[b].locked = true));
    expect(canSwapPanels(d, a, b)).toBe(false);
    let ok = true;
    d = produce(d, (x) => void (ok = swapPanels(x, a, b)));
    expect(ok).toBe(false);
  });
  it('同じページのコマどうしでも入れ替えられる', () => {
    let { d, p1 } = setup();
    const [a, b] = d.pages[p1].panelIds;
    let f = '';
    d = produce(d, (x) => {
      f = addFigure(x, p1, panelCenter(x.panels[a]), null);
    });
    const len = d.pages[p1].layerOrder.length;
    d = produce(d, (x) => void swapPanels(x, a, b));
    expect(d.figures[f].panelId).toBe(b);
    expect(d.pages[p1].layerOrder.length).toBe(len);
  });
});
