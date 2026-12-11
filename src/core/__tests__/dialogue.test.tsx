// 吹き出しのセリフ（1.17.0）：保存・消去・古いデータとの互換・画像ネームに描かないこと
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { addBubble, addCharacter, applyTemplate, createProject, setDialogue, setSpeaker } from '../ops';
import { bbox } from '../geometry';
import { migrateProject } from '../migrate';
import { COMMON_INSTRUCTIONS, pageNotes, textNameTemplate } from '../notes';
import { buildSvg } from '../../export/pngExport';
import { dialogueColumns } from '../../ui/EditAnnotations';

function withBubble() {
  let d = createProject('テスト作品');
  const pg = d.pageOrder[0];
  let id = '';
  d = produce(d, (x) => {
    id = addBubble(x, pg, { x: 300, y: 300 });
  });
  return { d, pg, id };
}

describe('吹き出しのセリフ', () => {
  it('入れたセリフが保存され、前後の空白は取り、改行は残す', () => {
    const { d, id } = withBubble();
    const d2 = produce(d, (x) => setDialogue(x, id, '  今日から\r\n漫画家だよ！ \n'));
    expect(d2.bubbles[id].dialogue).toBe('今日から\n漫画家だよ！');
  });

  it('空や空白だけにすると、セリフ未入力に戻る', () => {
    const { d, id } = withBubble();
    const d2 = produce(d, (x) => setDialogue(x, id, 'こんにちは'));
    const d3 = produce(d2, (x) => setDialogue(x, id, '   \n '));
    expect('dialogue' in d3.bubbles[id]).toBe(false);
  });

  it('セリフ欄のない古い作品（保存形式2）はそのまま開け、セリフ未入力として扱う', () => {
    const { d, id } = withBubble();
    const old = JSON.parse(JSON.stringify(d));
    delete old.bubbles[id].dialogue;
    old.bubbles[id].text = '古い名残の文字';
    const doc = migrateProject({ app: 'manga-name-tool', project: old });
    expect(doc.bubbles[id].dialogue).toBeUndefined();
  });

  it('セリフ入りの作品をバックアップから読み込んでも、セリフが残る', () => {
    const { d, id } = withBubble();
    const d2 = produce(d, (x) => setDialogue(x, id, '残ってね'));
    const doc = migrateProject(JSON.parse(JSON.stringify({ app: 'manga-name-tool', project: d2 })));
    expect(doc.bubbles[id].dialogue).toBe('残ってね');
  });

  it('画像ネームのPNG（もとのSVG）にはセリフを描かない＝吹き出しは空のまま', () => {
    const { d, pg, id } = withBubble();
    const d2 = produce(d, (x) => setDialogue(x, id, 'ぜったい描かないセリフ'));
    const page = d2.pages[pg];
    const { svg } = buildSvg(d2, page, { x: 0, y: 0, w: page.width, h: page.height });
    expect(svg).not.toContain('描');
    expect(svg).not.toContain('セリフ');
  });

  it('補助情報シートの最後に【セリフ一覧】（コマ番号・位置・話者・セリフ）を出す。改行は「／」', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const [big, left] = d.pages[pg].panelIds;
    const B = bbox(d.panels[big].points), Lb = bbox(d.panels[left].points);
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハナ');
      const b1 = addBubble(x, pg, { x: B.x + B.w * 0.5, y: B.y + B.h * 0.5 });
      setSpeaker(x, b1, a);
      setDialogue(x, b1, 'おはよう\nいい天気！');
      const b2 = addBubble(x, pg, { x: Lb.x + Lb.w * 0.5, y: Lb.y + Lb.h * 0.5 });
      setSpeaker(x, b2, 'narration');
      setDialogue(x, b2, 'そのころ…');
      addBubble(x, pg, { x: Lb.x + Lb.w * 0.5, y: Lb.y + Lb.h * 0.2 }); // セリフなしは一覧に出ない
    });
    const t = pageNotes(d, pg);
    expect(t).toContain('【セリフ一覧】');
    expect(t).toMatch(/・1コマ目（[^）]+）　[^\n]*（A＝ハナ）：「おはよう／いい天気！」/);
    expect(t).toMatch(/コマ目（[^）]+）　[^\n]*（なし（ナレーション））：「そのころ…」/);
    expect(t.match(/：「/g)?.length).toBe(2);
    expect(t).toContain('セリフは最後の【セリフ一覧】に従ってください');
    // 作画指示文：一覧を優先・「／」は改行
    expect(COMMON_INSTRUCTIONS).toContain('【セリフ一覧】を優先');
    expect(COMMON_INSTRUCTIONS).toContain('「／」は、吹き出しの中で改行する位置');
  });

  it('セリフを1つも入れていないページには【セリフ一覧】を出さない', () => {
    const { d, pg } = withBubble();
    const t = pageNotes(d, pg);
    expect(t).not.toContain('【セリフ一覧】');
    expect(t).toContain('セリフはテキストネームに従ってください');
  });

  it('テキストネームのひな形の「」に、吹き出しのセリフが入る（無ければ空の「」）', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    let id = '';
    d = produce(d, (x) => {
      id = addBubble(x, pg, { x: 300, y: 300 });
      addBubble(x, pg, { x: 500, y: 300 });
    });
    d = produce(d, (x) => setDialogue(x, id, 'やあ\nげんき？'));
    const t = textNameTemplate(d, pg);
    expect(t).toContain('「やあ／げんき？」');
    expect(t).toContain('「」');
  });

  it('編集画面の縦書き：改行で列を分け、長い行は折り返し、長音は縦用の字形にする', () => {
    expect(dialogueColumns('あいう\nえ', 2)).toEqual([['あ', 'い'], ['う'], ['え']]);
    expect(dialogueColumns('ラーメン', 10)[0]).toEqual(['ラ', '丨', 'メ', 'ン']);
  });
});
