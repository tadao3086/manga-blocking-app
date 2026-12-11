import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { addBubble, addFigure, applyTemplate, createProject } from '../ops';
import { bleed, currentGutter, dragTargets, duplicatePanel, setGutter, setVertices } from '../panelOps';
import { rectPoints } from '../geometry';

describe('2-A コマ割り', () => {
  it('余白：今の間隔を測り、まとめて変えられる', () => {
    for (const t of ['t4-v', 't4-grid', 't5-a', 't6-b']) {
      let d = createProject('t');
      const pg = d.pageOrder[0];
      d = produce(d, (x) => applyTemplate(x, pg, t));
      const g0 = currentGutter(d, pg)!;
      expect(g0).toBeGreaterThan(15);
      d = produce(d, (x) => setGutter(x, pg, 60));
      expect(currentGutter(d, pg)).toBeCloseTo(60, 0);
      d = produce(d, (x) => setGutter(x, pg, 8));
      expect(currentGutter(d, pg)).toBeCloseTo(8, 0);
    }
  });
  it('頂点の連動：縦の境目をはさんだ左右のコマは左右の動きだけ一緒に動き、上下のコマは動かない', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const [a, b] = d.pages[pg].panelIds; // 4段の上2つ（上下に並ぶ）
    const t1 = dragTargets(d, a, [2], true); // 上のコマの右下
    expect(t1.some((t) => t.panelId === b)).toBe(false); // 下のコマは連動しない
    d = produce(d, (x) => applyTemplate(x, pg, 't2-h')); // 左右2コマ
    const [r, l] = d.pages[pg].panelIds;
    const left = d.panels[l].points[0].x < d.panels[r].points[0].x ? l : r;
    const right = left === l ? r : l;
    const t2 = dragTargets(d, left, [2], true); // 左コマの右下
    const before = d.panels[right].points[3];
    d = produce(d, (x) => setVertices(x, t2, -40, 25));
    expect(d.panels[right].points[3].x).toBeCloseTo(before.x - 40, 5); // 左右は一緒に
    expect(d.panels[right].points[3].y).toBeCloseTo(before.y, 5); // 上下は動かない
  });
  it('断ち切り：辺がページ端へ', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const top = d.pages[pg].panelIds[0];
    d = produce(d, (x) => bleed(x, top, 'top'));
    expect(Math.min(...d.panels[top].points.map((p) => p.y))).toBe(0);
    d = produce(d, (x) => bleed(x, top, 'left'));
    expect(Math.min(...d.panels[top].points.map((p) => p.x))).toBe(0);
  });
  it('コマの複製：中身も複製して独立', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const pid = d.pages[pg].panelIds[0];
    const c = { x: 500, y: 200 };
    d = produce(d, (x) => {
      addFigure(x, pg, c, null);
      addBubble(x, pg, c);
    });
    let nid = '';
    d = produce(d, (x) => {
      nid = duplicatePanel(x, pid, pg)!;
    });
    expect(d.panels[nid].memberIds.length).toBe(d.panels[pid].memberIds.length);
    expect(d.panels[nid].memberIds.every((m) => !d.panels[pid].memberIds.includes(m))).toBe(true);
    const order = d.pages[pg].layerOrder;
    const lastFig = Math.max(...order.map((id, i) => (d.figures[id] ? i : -1)));
    const firstBub = Math.min(...order.map((id, i) => (d.bubbles[id] ? i : 999)));
    expect(lastFig).toBeLessThan(firstBub);
  });
});

import { insetPolygon } from '../geometry';
describe('切り取り用の内側の多角形', () => {
  it('四角を内側に縮める（向きに関係なく）', () => {
    const sq = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }];
    for (const poly of [sq, [...sq].reverse()]) {
      const r = insetPolygon(poly, 5);
      const xs = r.map((p) => p.x), ys = r.map((p) => p.y);
      expect(Math.min(...xs)).toBeCloseTo(5);
      expect(Math.max(...xs)).toBeCloseTo(95);
      expect(Math.min(...ys)).toBeCloseTo(5);
      expect(Math.max(...ys)).toBeCloseTo(45);
    }
  });
});

import { cropOf, visibleBounds } from '../figureModel';
import { setCrop, setFraming } from '../ops';
describe('切れ目', () => {
  it('上下の切れ目で見える範囲が狭くなり、端まで戻すと全身', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    let id = '';
    d = produce(d, (x) => {
      id = addFigure(x, pg, { x: 500, y: 300 }, null);
    });
    const f0 = d.figures[id];
    const full = visibleBounds(f0.view, f0.pose.joints, cropOf(f0));
    d = produce(d, (x) => setCrop(x, id, { top: 1.2, bottom: 0.3 }));
    const f1 = d.figures[id];
    expect(f1.framing).toBe('custom');
    const cut = visibleBounds(f1.view, f1.pose.joints, cropOf(f1));
    expect(cut.h).toBeLessThan(full.h * 0.6);
    d = produce(d, (x) => setFraming(x, id, 'bust'));
    expect(d.figures[id].crop).toBeUndefined();
    d = produce(d, (x) => setCrop(x, id, { top: null, bottom: null }));
    expect(d.figures[id].framing).toBe('full');
  });
});

import { figureCorners } from '../figureModel';
import { bbox as bboxOf } from '../geometry';
import { composeFigure } from '../ops';
describe('構図プリセット', () => {
  it('全身はコマ内、顔のアップは切れ目がコマの下、超アップはコマより大きい', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const pid = d.pages[pg].panelIds[0];
    const P = bboxOf(d.panels[pid].points);
    let id = '';
    d = produce(d, (x) => {
      id = addFigure(x, pg, { x: P.x + P.w / 2, y: P.y + P.h / 2 }, null);
    });
    d = produce(d, (x) => composeFigure(x, id, 'full'));
    let b = bboxOf(figureCorners(d.figures[id]));
    expect(b.y).toBeGreaterThanOrEqual(P.y - 1);
    expect(b.y + b.h).toBeLessThanOrEqual(P.y + P.h + 1);
    d = produce(d, (x) => composeFigure(x, id, 'face'));
    b = bboxOf(figureCorners(d.figures[id]));
    expect(b.y + b.h).toBeGreaterThan(P.y + P.h);
    expect(b.y).toBeGreaterThan(P.y - 1);
    d = produce(d, (x) => composeFigure(x, id, 'extreme'));
    b = bboxOf(figureCorners(d.figures[id]));
    expect(b.h).toBeGreaterThan(P.h);
    expect(d.figures[id].panelId).toBe(pid);
  });
});

describe('斜めの境界（1つの大ゴマと下の2コマ）', () => {
  it('大ゴマの右下を下げても、下の2コマは動かない（上下のコマは連動しない）', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const [top, l, r] = d.pages[pg].panelIds;
    const t = dragTargets(d, top, [2], true);
    d = produce(d, (x) => setVertices(x, t, 0, 100));
    expect(t.every((x) => x.panelId === top)).toBe(true);
    void l;
    void r;
  });
});

describe('形を変えるとき、境目をはさんだコマだけが一緒に動く（横2×縦3）', () => {
  // 1段目：左 L1・右 R1、2段目：L2・R2、3段目：L3・R3（すき間 20）
  const mk = () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => {
      const page = x.pages[pg];
      for (const id of page.panelIds) delete x.panels[id];
      page.panelIds = [];
      const rows = [60, 480, 900], h = 400;
      for (const [ri, y] of rows.entries())
        for (const [ci, xx] of [[0, 520], [1, 60]] as const) {
          const id = `${ri}${ci === 0 ? 'R' : 'L'}`;
          x.panels[id] = { id, pageId: pg, points: rectPoints({ x: xx, y, w: 420, h }), memberIds: [], allowOverflow: false, locked: false, textName: '' };
          page.panelIds.push(id);
        }
    });
    return { d, pg };
  };
  const pts = (d: ReturnType<typeof createProject>, id: string) => d.panels[id].points.map((p) => [Math.round(p.x), Math.round(p.y)]);

  it('1段目左の右下の角を左右に動かすと、1段目右だけが一緒に動き、2段目は動かない', () => {
    const { d } = mk();
    const br = d.panels['0L'].points.findIndex((p) => p.x === 480 && p.y === 460);
    const targets = dragTargets(d, '0L', [br], true);
    const after = produce(d, (x) => setVertices(x, targets, -60, 0));
    expect(after.panels['0L'].points[br]).toEqual({ x: 420, y: 460 });
    expect(pts(after, '0R')).toContainEqual([460, 460]); // 右コマの左下も左へ
    expect(pts(after, '0R')).toContainEqual([520, 60]); // 右コマの左上は動かない（割合0）
    for (const id of ['1L', '1R', '2L', '2R']) expect(pts(after, id)).toEqual(pts(d, id));
  });

  it('1段目左の右の辺を左右に動かしても、2段目は動かない', () => {
    const { d } = mk();
    const ps = d.panels['0L'].points;
    const tr = ps.findIndex((p) => p.x === 480 && p.y === 60), br = ps.findIndex((p) => p.x === 480 && p.y === 460);
    const idxs = (tr + 1) % 4 === br ? [tr, br] : [br, tr];
    const after = produce(d, (x) => setVertices(x, dragTargets(d, '0L', idxs, true), 40, 0));
    expect(pts(after, '0R')).toContainEqual([560, 60]);
    expect(pts(after, '0R')).toContainEqual([560, 460]);
    for (const id of ['1L', '1R', '2L', '2R']) expect(pts(after, id)).toEqual(pts(d, id));
  });

  it('1段目左の下の辺を上下に動かしても、上下のコマは動かない', () => {
    const { d } = mk();
    const ps = d.panels['0L'].points;
    const bl = ps.findIndex((p) => p.x === 60 && p.y === 460), br = ps.findIndex((p) => p.x === 480 && p.y === 460);
    const idxs = (bl + 1) % 4 === br ? [bl, br] : [br, bl];
    const after = produce(d, (x) => setVertices(x, dragTargets(d, '0L', idxs, true), 0, 30));
    expect(pts(after, '0L')).toContainEqual([60, 490]);
    for (const id of ['0R', '1L', '1R', '2L', '2R']) expect(pts(after, id)).toEqual(pts(d, id));
  });
});
