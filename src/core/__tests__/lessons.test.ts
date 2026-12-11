import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { courseById, COURSES, type LessonCtx } from '../lessons';
import { addBubble, addPart, updateBubble, updatePart, addFigure, deleteElement, setFraming, setJoint, setPose, updateFigure, reorderElement } from '../ops';
import type { ProjectDoc } from '../types';

const ctx = (doc: ProjectDoc, base: ProjectDoc, signals: string[] = []): LessonCtx => ({ doc, base, signals: new Set(signals) });

describe('基礎チュートリアル', () => {
  it('コース一覧：共通・人物・パーツ・吹き出し・見本は始められる', () => {
    expect(COURSES.filter((c) => c.create).map((c) => c.id)).toEqual(['common', 'figure', 'part', 'bubble', 'panel', 'page', 'sample']);
  });

  it('共通の操作：合図と作品の変化で判定する', () => {
    const c = courseById('common');
    const base = c.create!();
    const [zoom, select, longpress, layer, del, undo] = c.steps;
    expect(zoom.done(ctx(base, base))).toBe(false);
    expect(zoom.done(ctx(base, base, ['zoom']))).toBe(true);
    expect(select.done(ctx(base, base, ['select']))).toBe(true);
    expect(longpress.done(ctx(base, base, ['longpress']))).toBe(true);
    const figId = Object.keys(base.figures)[0];
    const layered = produce(base, (d) => reorderElement(d, figId, 'front'));
    expect(layer.done(ctx(layered, base))).toBe(true);
    const bubbleId = Object.keys(base.bubbles)[0];
    const deleted = produce(base, (d) => deleteElement(d, bubbleId));
    expect(del.done(ctx(deleted, base))).toBe(true);
    expect(undo.done(ctx(base, base, ['undo']))).toBe(true);
  });

  it('人物：置く → 動かす → 大きさ → ポーズ → 関節 → 向き → 範囲 → キャラ', () => {
    const c = courseById('figure');
    let doc = c.create!();
    const [place, move, size, pose, joint, view, framing, who] = c.steps;
    let base = doc;
    let id = '';
    doc = produce(doc, (d) => void (id = addFigure(d, d.pageOrder[0], { x: 500, y: 500 }, d.characters[0].id)));
    expect(place.done(ctx(doc, base))).toBe(true);
    base = doc;
    expect(move.done(ctx(doc, base))).toBe(false);
    doc = produce(doc, (d) => updateFigure(d, id, { x: d.figures[id].x + 30 }));
    expect(move.done(ctx(doc, base))).toBe(true);
    base = doc;
    doc = produce(doc, (d) => updateFigure(d, id, { scale: d.figures[id].scale * 1.3 }));
    expect(size.done(ctx(doc, base))).toBe(true);
    base = doc;
    doc = produce(doc, (d) => setPose(d, id, 'wave'));
    expect(pose.done(ctx(doc, base))).toBe(true);
    base = doc;
    doc = produce(doc, (d) => setJoint(d, id, { elbowL: 40 }));
    expect(joint.done(ctx(doc, base))).toBe(true);
    base = doc;
    doc = produce(doc, (d) => updateFigure(d, id, { flipX: true }));
    expect(view.done(ctx(doc, base))).toBe(true);
    base = doc;
    doc = produce(doc, (d) => setFraming(d, id, 'bust'));
    expect(framing.done(ctx(doc, base))).toBe(true);
    base = doc;
    doc = produce(doc, (d) => updateFigure(d, id, { characterId: d.characters[1].id }));
    expect(who.done(ctx(doc, base))).toBe(true);
  });

  it('パーツ：置く → 種類 → 大きさ → 反転 → キャラ', () => {
    const c = courseById('part');
    let doc = c.create!();
    const [place, kind, size, flip, who] = c.steps;
    let base = doc;
    let id = '';
    doc = produce(doc, (d) => void (id = addPart(d, d.pageOrder[0], { x: 500, y: 500 }, 'hand-open', d.characters[0].id)));
    expect(place.done(ctx(doc, base))).toBe(true);
    const steps: [typeof kind, (d: ProjectDoc) => void][] = [
      [kind, (d) => updatePart(d, id, { kind: 'hand-point' })],
      [size, (d) => updatePart(d, id, { scale: d.parts[id].scale * 1.5 })],
      [flip, (d) => updatePart(d, id, { flipX: !d.parts[id].flipX })],
      [who, (d) => updatePart(d, id, { characterId: d.characters[1].id })],
    ];
    for (const [st, fn] of steps) {
      base = doc;
      expect(st.done(ctx(doc, base))).toBe(false);
      doc = produce(doc, fn);
      expect(st.done(ctx(doc, base))).toBe(true);
    }
  });

  it('吹き出し：置く → 動かす → しっぽ → 形 → 話者 → 反転', () => {
    const c = courseById('bubble');
    let doc = c.create!();
    expect(Object.keys(doc.figures)).toHaveLength(2);
    const [place, move, tail, shape, speaker, flip] = c.steps;
    let base = doc;
    let id = '';
    doc = produce(doc, (d) => void (id = addBubble(d, d.pageOrder[0], { x: 500, y: 400 })));
    expect(place.done(ctx(doc, base))).toBe(true);
    const steps: [typeof move, (d: ProjectDoc) => void][] = [
      [move, (d) => updateBubble(d, id, { x: d.bubbles[id].x + 30 })],
      [tail, (d) => updateBubble(d, id, { tail: { x: d.bubbles[id].tail.x + 20, y: d.bubbles[id].tail.y } })],
      [shape, (d) => updateBubble(d, id, { shape: 'jagged' })],
      [speaker, (d) => updateBubble(d, id, { speakerId: d.characters[0].id })],
      [flip, (d) => updateBubble(d, id, { flipX: !d.bubbles[id].flipX })],
    ];
    for (const [st, fn] of steps) {
      base = doc;
      expect(st.done(ctx(doc, base))).toBe(false);
      doc = produce(doc, fn);
      expect(st.done(ctx(doc, base))).toBe(true);
    }
  });
});

describe('見本をまねして作ろう（チェックリスト）', () => {
  it('お手本の作品なら、最後の手順以外の全チェックが✓になる', async () => {
    const { readFileSync } = await import('node:fs');
    const { migrateProject } = await import('../migrate');
    const raw = JSON.parse(readFileSync(new URL('../../../public/samples/sample2-project.json', import.meta.url), 'utf8'));
    const doc = migrateProject(raw);
    const c = courseById('sample');
    const results = c.steps.map((s) => s.done({ doc, base: doc, signals: new Set() }));
    expect(results).toEqual([true, true, true, true, true, true, true, false]);
  });
});

describe('人物を置くときの重なりよけ', () => {
  it('同じコマのまん中に2人目を置くと、横にずれる', async () => {
    const { addFigure, nudgeNewFigure } = await import('../ops');
    const { bbox } = await import('../geometry');
    const { figureCorners } = await import('../figureModel');
    let doc = courseById('figure').create!();
    const pg = doc.pageOrder[0];
    let a = '', b = '';
    doc = produce(doc, (d) => {
      const box = bbox(d.panels[d.pages[pg].panelIds[0]].points);
      const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
      a = addFigure(d, pg, c, d.characters[0].id);
      nudgeNewFigure(d, a);
      b = addFigure(d, pg, c, d.characters[1].id);
      nudgeNewFigure(d, b);
    });
    const ba = bbox(figureCorners(doc.figures[a]));
    const bb = bbox(figureCorners(doc.figures[b]));
    const overlapW = Math.min(ba.x + ba.w, bb.x + bb.w) - Math.max(ba.x, bb.x);
    expect(doc.figures[a].x).not.toBe(doc.figures[b].x);
    expect(overlapW).toBeLessThan(ba.w * 0.5);
  });
});

describe('コマ・ページのコース', () => {
  it('コマ：テンプレート → 形 → 足す → 消す → 拡大 → カメラ → 断ち切り → メモ', async () => {
    const ops = await import('../ops');
    const c = courseById('panel');
    let doc = c.create!();
    const pg = doc.pageOrder[0];
    const steps = c.steps;
    const run = (k: number, fn: (d: ProjectDoc) => void, signals: string[] = []) => {
      const base = doc;
      expect(steps[k].done(ctx(doc, base, []))).toBe(false);
      doc = produce(doc, fn);
      expect(steps[k].done(ctx(doc, base, signals))).toBe(true);
    };
    run(0, (d) => ops.applyTemplate(d, pg, 't4-grid'));
    run(1, (d) => { const p = d.panels[d.pages[pg].panelIds[0]]; p.points[0] = { x: p.points[0].x + 30, y: p.points[0].y }; });
    run(2, (d) => void ops.addPanel(d, pg, { x: 500, y: 500 }));
    run(3, (d) => ops.deletePanel(d, d.pages[pg].panelIds[0]));
    run(4, () => {}, ['panel-open']);
    run(5, (d) => ops.setCamera(d, d.pages[pg].panelIds[0], 'high'));
    const { bleed } = await import('../panelOps');
    run(6, (d) => bleed(d, d.pages[pg].panelIds[0], 'top'));
    run(7, (d) => { d.panels[d.pages[pg].panelIds[0]].textName = 'Aが振り向く'; });
  });

  it('ページ：足す → 比率 → となり → 複製 → 並べ替え → 消す → 書き出し', async () => {
    const ops = await import('../ops');
    const c = courseById('page');
    expect(c.start).toBe('project');
    let doc = c.create!();
    const steps = c.steps;
    const run = (k: number, fn: (d: ProjectDoc) => void, signals: string[] = []) => {
      const base = doc;
      expect(steps[k].done(ctx(doc, base, []))).toBe(false);
      doc = produce(doc, fn);
      expect(steps[k].done(ctx(doc, base, signals))).toBe(true);
    };
    run(0, (d) => void ops.addPage(d, d.pages[d.pageOrder[0]].aspectId, 't1'));
    run(1, (d) => ops.changeAspect(d, d.pageOrder[0], '9:16'));
    run(2, () => {}, ['page-move']);
    run(3, (d) => void ops.duplicatePage(d, d.pageOrder[0]));
    run(4, (d) => ops.movePage(d, d.pageOrder[0], 1));
    run(5, (d) => ops.deletePage(d, d.pageOrder[0]));
    run(6, () => {}, ['export']);
  });
});
