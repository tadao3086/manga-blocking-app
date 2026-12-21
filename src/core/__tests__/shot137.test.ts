import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { figureCorners, figureGeometry, figJoints, visibleBounds } from '../figureModel';
import { bbox } from '../geometry';
import { pageNotes } from '../notes';
import { addFigure, addPart, addCharacter, applyShot, applyTemplate, createProject, setBodyType, shotOf, SHOTS } from '../ops';

const setup = () => {
  let d = createProject('t');
  const pg = d.pageOrder[0];
  let fid = '', pid = '';
  d = produce(d, (x) => {
    applyTemplate(x, pg, 't1');
    pid = x.pages[pg].panelIds[0];
    const r = bbox(x.panels[pid].points);
    const c = addCharacter(x, 'ミオ');
    fid = addFigure(x, pg, { x: r.x + r.w / 2, y: r.y + r.h / 2 }, c);
  });
  return { d, pg, fid, pid };
};

describe('ショット7段階（1.37.0）', () => {
  it('人物のショットは、押したものとして読める', () => {
    for (const s of ['long', 'full', 'knee', 'bust', 'face'] as const) {
      let { d, fid } = setup();
      d = produce(d, (x) => void applyShot(x, fid, s));
      expect(shotOf(d.figures[fid]), s).toBe(s);
    }
    expect(SHOTS.length).toBe(7);
  });

  it('ロングは小さく、顔アップは大きい', () => {
    const h = (s: 'long' | 'face') => {
      let { d, fid } = setup();
      d = produce(d, (x) => void applyShot(x, fid, s));
      return d.figures[fid].scale;
    };
    expect(h('long')).toBeLessThan(h('face'));
  });

  it('目だけ・部分は、同じコマ・同じキャラのパーツに置き換わる', () => {
    for (const s of ['eyes', 'part'] as const) {
      let { d, fid, pid } = setup();
      const cid = d.figures[fid].characterId;
      let nid = '';
      d = produce(d, (x) => { nid = applyShot(x, fid, s); });
      expect(d.figures[fid]).toBeUndefined();
      expect(d.parts[nid].kind).toBe(s === 'eyes' ? 'eyes' : 'hand-open');
      expect(d.parts[nid].panelId).toBe(pid);
      expect(d.parts[nid].characterId).toBe(cid);
    }
  });
});

describe('ミニキャラ・顔アイコン（1.37.0）', () => {
  it('2頭身は頭が大きく、背が低い。足元の位置は変わらない', () => {
    let { d, pg, fid } = setup();
    const f0 = d.figures[fid];
    const g0 = figureGeometry(f0.view, figJoints(f0));
    const foot0 = bbox(figureCorners(f0));
    d = produce(d, (x) => setBodyType(x, fid, 'sd2'));
    const f1 = d.figures[fid];
    const g1 = figureGeometry(f1.view, figJoints(f1));
    expect(g1.headR).toBeGreaterThan(g0.headR);
    expect(visibleBounds(f1.view, figJoints(f1)).h).toBeLessThan(visibleBounds(f0.view, figJoints(f0)).h);
    const foot1 = bbox(figureCorners(f1));
    expect(Math.abs(foot1.y + foot1.h - (foot0.y + foot0.h))).toBeLessThan(2);
    expect(pageNotes(d, pg)).toContain('ミニキャラ（2頭身）');
    d = produce(d, (x) => setBodyType(x, fid, null));
    expect(d.figures[fid].body).toBeUndefined();
  });

  it('顔アイコンのパーツは、補助情報シートに書かれる', () => {
    let { d, pg, pid } = setup();
    d = produce(d, (x) => {
      const r = bbox(x.panels[pid].points);
      addPart(x, pg, { x: r.x + r.w * 0.8, y: r.y + r.h * 0.2 }, 'icon-face', x.characters[0].id);
    });
    expect(pageNotes(d, pg)).toContain('顔アイコン');
  });
});
