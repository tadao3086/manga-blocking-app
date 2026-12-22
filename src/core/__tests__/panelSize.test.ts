import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { addBubble, addFigure, applyTemplate, createProject, panelCenter } from '../ops';
import { scalePanel } from '../panelOps';
import { bbox } from '../geometry';

function setup() {
  let d = createProject('t');
  const pg = d.pageOrder[0];
  d = produce(d, (x) => applyTemplate(x, pg, 't4-v'));
  const pid = d.pages[pg].panelIds[1];
  let fig = '', bub = '';
  d = produce(d, (x) => {
    fig = addFigure(x, pg, panelCenter(x.panels[pid]), null);
    bub = addBubble(x, pg, panelCenter(x.panels[pid]));
  });
  return { d, pg, pid, fig, bub };
}

describe('コマの大きさ（1.30.0）', () => {
  it('コマと中身がまん中を基準にいっしょに大きくなる', () => {
    let { d, pid, fig, bub } = setup();
    const b0 = bbox(d.panels[pid].points);
    const f0 = { ...d.figures[fig] }, u0 = { ...d.bubbles[bub], tail: { ...d.bubbles[bub].tail } };
    d = produce(d, (x) => void scalePanel(x, pid, 1.5));
    const b1 = bbox(d.panels[pid].points);
    expect(b1.w).toBeCloseTo(b0.w * 1.5, 5);
    expect(b1.x + b1.w / 2).toBeCloseTo(b0.x + b0.w / 2, 5);
    expect(d.figures[fig].scale).toBeCloseTo(f0.scale * 1.5, 5);
    expect(d.bubbles[bub].w).toBeCloseTo(u0.w * 1.5, 5);
    const c = { x: b0.x + b0.w / 2, y: b0.y + b0.h / 2 };
    expect(d.figures[fig].x - c.x).toBeCloseTo((f0.x - c.x) * 1.5, 5);
    expect(d.bubbles[bub].tail.y - c.y).toBeCloseTo((u0.tail.y - c.y) * 1.5, 5);
    // 所属は変わらない
    expect(d.figures[fig].panelId).toBe(pid);
  });
  it('縮めて広げると元に戻る', () => {
    let { d, pid, fig } = setup();
    const snap = JSON.stringify([d.panels[pid].points, d.figures[fig].x, d.figures[fig].scale]);
    d = produce(d, (x) => void scalePanel(x, pid, 0.8));
    d = produce(d, (x) => void scalePanel(x, pid, 1 / 0.8));
    const now = [d.panels[pid].points, d.figures[fig].x, d.figures[fig].scale];
    const was = JSON.parse(snap);
    expect(now[1]).toBeCloseTo(was[1], 5);
    expect(now[2]).toBeCloseTo(was[2], 5);
  });
  it('ロック中のコマ・小さすぎる大きさは変えない', () => {
    let { d, pid } = setup();
    const before = JSON.stringify(d.panels[pid].points);
    let ok = true;
    d = produce(d, (x) => void (ok = scalePanel(x, pid, 0.01)));
    expect(ok).toBe(false);
    expect(JSON.stringify(d.panels[pid].points)).toBe(before);
    d = produce(d, (x) => void (x.panels[pid].locked = true));
    d = produce(d, (x) => void (ok = scalePanel(x, pid, 1.2)));
    expect(ok).toBe(false);
  });
});
