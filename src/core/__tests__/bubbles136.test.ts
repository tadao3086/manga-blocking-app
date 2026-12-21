import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { bbox, pointInPolygon } from '../geometry';
import { pageNotes, textNameTemplate } from '../notes';
import {
  addBubble, addSfx, applyTemplate, bridgeBubble, createProject, deleteElement, duplicatePage, linkBubble, setDialogue, setOffscreen, setVoice,
} from '../ops';
import { duplicatePanel } from '../panelOps';

const setup = () => {
  let d = createProject('t');
  const pg = d.pageOrder[0];
  d = produce(d, (x) => applyTemplate(x, pg, 't2-v'));
  const [top, bottom] = d.pages[pg].panelIds;
  return { d, pg, top, bottom };
};
const centerOf = (d: ReturnType<typeof createProject>, pid: string) => {
  const r = bbox(d.panels[pid].points);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};

describe('擬音の置き場所（1.36.0）', () => {
  it('補助情報シートに番号つきで書かれ、セリフ一覧と吹き出しの行には入らない', () => {
    let { d, pg, top } = setup();
    let sid = '', bid = '';
    d = produce(d, (x) => {
      sid = addSfx(x, pg, centerOf(x, top), 'ドン！');
      bid = addBubble(x, pg, centerOf(x, top));
      setDialogue(x, bid, 'こんにちは');
    });
    expect(d.bubbles[sid].panelId).toBe(top);
    const notes = pageNotes(d, pg);
    expect(notes).toMatch(/・擬音 S1：.*「ドン！」（太く角ばった描き文字/);
    expect(notes).toContain('点線の四角');
    const list = notes.slice(notes.lastIndexOf('【セリフ一覧】'));
    expect(list).toContain('こんにちは');
    expect(list).not.toContain('ドン！');
    expect(notes.match(/［吹き出し］/g)?.length).toBe(1);
    expect(textNameTemplate(d, pg)).toContain('演出・効果音：擬音「ドン！」');
  });
});

describe('吹き出しの置き方（1.36.0）', () => {
  it('声の大きさで大きさが変わり、元に戻せる', () => {
    let { d, pg, top } = setup();
    let id = '';
    d = produce(d, (x) => { id = addBubble(x, pg, centerOf(x, top)); });
    const w0 = d.bubbles[id].w, cx0 = d.bubbles[id].x + w0 / 2;
    d = produce(d, (x) => setVoice(x, id, 'loud'));
    expect(d.bubbles[id].w).toBeCloseTo(w0 * 1.35);
    expect(d.bubbles[id].x + d.bubbles[id].w / 2).toBeCloseTo(cx0);
    expect(pageNotes(d, pg)).toContain('声：大声');
    d = produce(d, (x) => setVoice(x, id, 'small'));
    d = produce(d, (x) => setVoice(x, id, null));
    expect(d.bubbles[id].w).toBeCloseTo(w0);
    expect(d.bubbles[id].voice).toBeUndefined();
  });

  it('画面外の声：しっぽがコマの外に出て、シートに書かれる', () => {
    let { d, pg, top } = setup();
    let id = '';
    d = produce(d, (x) => { id = addBubble(x, pg, centerOf(x, top)); setOffscreen(x, id, true); });
    expect(pointInPolygon(d.bubbles[id].tail, d.panels[top].points)).toBe(false);
    expect(pageNotes(d, pg)).toContain('画面外の声');
  });

  it('コマをまたぐ：どのコマにも属さず、またぐ位置が書かれる', () => {
    let { d, pg, top, bottom } = setup();
    let id = '';
    d = produce(d, (x) => {
      id = addBubble(x, pg, centerOf(x, top));
      bridgeBubble(x, id);
      const a = bbox(x.panels[top].points), b = bbox(x.panels[bottom].points);
      const mid = (a.y + a.h + b.y) / 2;
      const bb = x.bubbles[id];
      bb.y = mid - bb.h / 2;
    });
    expect(d.bubbles[id].panelId).toBeNull();
    expect(pageNotes(d, pg)).toMatch(/をまたぐ位置/);
  });

  it('つなげる：削除・複製でつなぎが正しく付け替わる', () => {
    let { d, pg, top } = setup();
    let a = '', b = '';
    d = produce(d, (x) => {
      a = addBubble(x, pg, centerOf(x, top));
      b = addBubble(x, pg, centerOf(x, top));
      linkBubble(x, a, b);
    });
    expect(d.bubbles[a].linkTo).toBe(b);
    expect(pageNotes(d, pg)).toContain('つなげた形');
    // パネルの複製：相手もいっしょに複製され、新しい相手につながる
    let np = '';
    d = produce(d, (x) => { np = duplicatePanel(x, top, pg)!; });
    const copies = d.panels[np].memberIds.map((m) => d.bubbles[m]).filter(Boolean);
    const linked = copies.find((c) => c.linkTo);
    expect(linked && copies.some((c) => c.id === linked.linkTo)).toBe(true);
    // ページの複製
    let p2 = '';
    d = produce(d, (x) => { p2 = duplicatePage(x, pg)!; });
    for (const c of Object.values(d.bubbles).filter((x) => x.pageId === p2 && x.linkTo)) expect(d.bubbles[c.linkTo!].pageId).toBe(p2);
    // 相手を消すと、つなぎも外れる
    d = produce(d, (x) => deleteElement(x, b));
    expect(d.bubbles[a].linkTo).toBeUndefined();
  });
});
