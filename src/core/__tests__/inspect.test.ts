import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { bbox } from '../geometry';
import { headCircle, inspect, spreads } from '../inspect';
import { addBubble, addCharacter, addFigure, addPage, createProject, setDialogue, setSpeaker, updateBubble, updateFigure } from '../ops';
import type { ProjectDoc } from '../types';

const centerOf = (d: ProjectDoc, pid: string) => {
  const r = bbox(d.panels[pid].points);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};
const kinds = (d: ProjectDoc) => inspect(d).map((f) => f.key.split(':')[0]);

describe('ネームの点検', () => {
  it('何も置いていない作品では、気づきは出ない', () => {
    expect(inspect(createProject('t'))).toEqual([]);
  });

  it('吹き出しが顔に重なると要修正', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const top = d.pages[pg].panelIds[0];
    d = produce(d, (x) => {
      const c = addCharacter(x, 'ミオ');
      const f = addFigure(x, pg, centerOf(x, top), c);
      const head = headCircle(x.figures[f])!;
      const b = addBubble(x, pg, head.c);
      updateBubble(x, b, { x: head.c.x - 60, y: head.c.y - 40, w: 120, h: 80 });
    });
    const f = inspect(d).find((x) => x.key.startsWith('face-hidden'));
    expect(f?.severity).toBe('要修正');
    expect(f?.text).toContain('顔に重なって');
  });

  it('しっぽが別の吹き出しに刺さると要修正', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const top = d.pages[pg].panelIds[0];
    d = produce(d, (x) => {
      const c = centerOf(x, top);
      const a = addBubble(x, pg, c);
      const b = addBubble(x, pg, c);
      updateBubble(x, a, { x: c.x - 300, y: c.y - 60, w: 160, h: 100 });
      updateBubble(x, b, { x: c.x + 100, y: c.y - 60, w: 160, h: 100, tail: { x: c.x - 220, y: c.y - 10 }, tailType: 'normal' });
    });
    expect(kinds(d)).toContain('tail-into');
  });

  it('テキストネームの順と吹き出しの読む順がちがうと注意', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const top = d.pages[pg].panelIds[0];
    d = produce(d, (x) => {
      const c = centerOf(x, top);
      const right = addBubble(x, pg, c);
      const left = addBubble(x, pg, c);
      updateBubble(x, right, { x: c.x + 100, y: c.y - 60, w: 160, h: 100, tailType: 'none' });
      updateBubble(x, left, { x: c.x - 300, y: c.y - 60, w: 160, h: 100, tailType: 'none' });
      setDialogue(x, right, 'それはこっちのセリフ');
      setDialogue(x, left, 'おはようございます');
      x.panels[top].textName = '・ミオ「おはようございます」\n・ハナ「それはこっちのセリフ」';
    });
    expect(kinds(d)).toContain('bubble-order');
  });

  it('会話しているのに視線が決まっていない人物がいると確認、決めれば消える', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const top = d.pages[pg].panelIds[0];
    let a = '', b = '', ca = '', cb = '';
    d = produce(d, (x) => {
      const c = centerOf(x, top);
      ca = addCharacter(x, 'ミオ');
      cb = addCharacter(x, 'ハナ');
      a = addFigure(x, pg, { x: c.x - 250, y: c.y }, ca);
      b = addFigure(x, pg, { x: c.x + 250, y: c.y }, cb);
      const bub = addBubble(x, pg, { x: c.x, y: c.y - 150 });
      setSpeaker(x, bub, ca);
    });
    expect(kinds(d)).toContain('gaze');
    d = produce(d, (x) => {
      updateFigure(x, a, { lookAt: cb });
      updateFigure(x, b, { lookAt: ca });
    });
    expect(kinds(d)).not.toContain('gaze');
  });

  it('本の見開きのとき：組み方と、綴じ目の近くの吹き出し', () => {
    let d = createProject('t');
    d = produce(d, (x) => {
      addPage(x, '9:16', 't4-v');
      addPage(x, '9:16', 't4-v');
    });
    expect(spreads(d)).toEqual([]);
    const [p1, p2, p3] = d.pageOrder;
    expect(spreads({ ...d, reading: 'book-right' })).toEqual([{ right: p1, left: p2 }, { right: p3, left: null }]);
    expect(spreads({ ...d, reading: 'book-left' })).toEqual([{ right: null, left: p1 }, { right: p2, left: p3 }]);
    const top = d.pages[p1].panelIds[0];
    d = produce(d, (x) => {
      const c = centerOf(x, top);
      const b = addBubble(x, p1, c);
      updateBubble(x, b, { x: 20, y: c.y - 50, w: 140, h: 100 });
    });
    expect(kinds(d)).not.toContain('gutter');
    // 1ページ目が右ページ：綴じ目は左の端
    expect(kinds({ ...d, reading: 'book-right' })).toContain('gutter');
    // 1ページ目が左ページ：綴じ目は右の端なので、左の端の吹き出しは問題なし
    expect(kinds({ ...d, reading: 'book-left' })).not.toContain('gutter');
  });

  it('同じ形と大きさのコマが中身入りで3つ以上続くと確認', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => {
      for (const id of x.pages[pg].panelIds) addBubble(x, pg, centerOf(x, id));
    });
    expect(kinds(d)).toContain('same-size');
    expect(kinds(d)).toContain('wide-tiers');
  });
});
