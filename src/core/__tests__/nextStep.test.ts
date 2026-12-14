import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { nextStep } from '../nextStep';
import { addBubble, addCharacter, addFigure, addPage, applyTemplate, createProject, updateFigure } from '../ops';
import { bbox } from '../geometry';
import type { ProjectDoc } from '../types';

const centerOf = (doc: ProjectDoc, panelId: string) => {
  const b = bbox(doc.panels[panelId].points);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
};

describe('次の一歩', () => {
  it('キャラ登録 → コマ割り → 人物 → 誰か → 吹き出し → 書き出し の順に案内する', () => {
    let doc = createProject('テスト');
    const p1 = doc.pageOrder[0];
    doc = produce(doc, (d) => applyTemplate(d, p1, 't1'));

    let s = nextStep(doc);
    expect(s.step).toBe('chars');
    expect(s.index).toBe(0);

    doc = produce(doc, (d) => void addCharacter(d, 'ミミ'));
    s = nextStep(doc);
    expect(s.step).toBe('panels');
    expect(s.title).toContain('P1');

    doc = produce(doc, (d) => applyTemplate(d, p1, 't2-v'));
    s = nextStep(doc);
    expect(s.step).toBe('figures');
    const [a, b] = doc.pages[p1].panelIds;
    expect(s.action).toMatchObject({ kind: 'add-figure', pageId: p1 });

    let figId = '';
    doc = produce(doc, (d) => {
      figId = addFigure(d, p1, centerOf(d, a), null);
      addFigure(d, p1, centerOf(d, b), d.characters[0].id);
    });
    s = nextStep(doc);
    expect(s.step).toBe('who');
    expect(s.action).toMatchObject({ kind: 'fig-char', figureId: figId });

    doc = produce(doc, (d) => updateFigure(d, figId, { characterId: d.characters[0].id }));
    s = nextStep(doc);
    expect(s.step).toBe('bubbles');

    doc = produce(doc, (d) => void addBubble(d, p1, centerOf(d, a)));
    s = nextStep(doc);
    expect(s.step).toBe('export');
    expect(s.skipKey).toBeUndefined();
  });

  it('「このままでOK」で飛ばしたものは案内しない', () => {
    let doc = createProject('テスト');
    const p1 = doc.pageOrder[0];
    doc = produce(doc, (d) => applyTemplate(d, p1, 't1'));
    const skips = new Set(['chars:all', `panels:${p1}`]);
    const s = nextStep(doc, { skips });
    expect(s.step).toBe('figures');
    skips.add(`figures:${doc.pages[p1].panelIds[0]}`);
    skips.add(`bubbles:${p1}`);
    expect(nextStep(doc, { skips }).step).toBe('export');
  });

  it('「このページは人物なしでOK」は、そのページの人物のいないコマをまとめて飛ばす', () => {
    let doc = createProject('テスト');
    let p2 = '';
    doc = produce(doc, (d) => {
      applyTemplate(d, d.pageOrder[0], 't4-v');
      p2 = addPage(d, d.pages[d.pageOrder[0]].aspectId, 't1');
    });
    const p1 = doc.pageOrder[0];
    expect(doc.pages[p1].panelIds.length).toBeGreaterThan(1);
    const skips = new Set(['chars:all', `panels:${p2}`]);
    const s = nextStep(doc, { skips });
    expect(s.step).toBe('figures');
    expect(s.skipKey).toBe(`figures-page:${p1}`);
    expect(s.skipLabel).toBe('このページは人物なしでOK');
    skips.add(s.skipKey!);
    const next = nextStep(doc, { skips });
    expect(next.step).toBe('figures');
    expect(next.title).toContain('P2');
  });

  it('開いているページを先に案内する', () => {
    let doc = createProject('テスト');
    let p2 = '';
    doc = produce(doc, (d) => {
      void addCharacter(d, 'ミミ');
      applyTemplate(d, d.pageOrder[0], 't1');
      p2 = addPage(d, d.pages[d.pageOrder[0]].aspectId, 't1');
    });
    expect(nextStep(doc).title).toContain('P1');
    const s = nextStep(doc, { preferPageId: p2 });
    expect(s.title).toContain('P2');
    expect(s.action).toMatchObject({ kind: 'template', pageId: p2 });
  });
});
