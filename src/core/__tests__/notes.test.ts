import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { bbox } from '../geometry';
import { COMMON_INSTRUCTIONS, pageNotes, panelTemplate, textNameTemplate } from '../notes';
import { addBubble, addCharacter, addFigure, addPart, applyTemplate, createProject, setCamera, setSpeaker, speakerLabel, updateBubble, setView } from '../ops';

describe('補助情報シート', () => {
  it('キャラID・人物の位置・吹き出しの話者ID・カメラ・テキストネームを数値なしで書く', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const [big, left, right] = d.pages[pg].panelIds;
    const B = bbox(d.panels[big].points);
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハナ');
      const b = addCharacter(x, 'ソラ');
      addFigure(x, pg, { x: B.x + B.w * 0.8, y: B.y + B.h * 0.5 }, a);
      addFigure(x, pg, { x: B.x + B.w * 0.2, y: B.y + B.h * 0.5 }, b);
      const bub = addBubble(x, pg, { x: B.x + B.w * 0.8, y: B.y + B.h * 0.3 });
      updateBubble(x, bub, { speakerId: a, text: '古いセリフ' });
      const R = bbox(x.panels[right].points);
      addPart(x, pg, { x: R.x + R.w / 2, y: R.y + R.h / 2 }, 'hand-point', b);
      setCamera(x, big, 'high');
      x.panels[left].textName = 'ソラが驚く';
    });
    const t = pageNotes(d, pg);
    console.log(t);
    expect(t).toContain('【キャラID】A＝ハナ／B＝ソラ');
    expect(t).toContain('右側の人物＝A（ハナ）');
    expect(t).toContain('左側の人物＝B（ソラ）');
    expect(t).toContain('話者ID：A');
    expect(t).toContain('カメラ：俯瞰');
    expect(t).toContain('テキストネーム：ソラが驚く');
    expect(t).toContain('手（指さす）＝B（ソラ）のもの');
    expect(t).not.toContain('古いセリフ'); // セリフは出さない
    // 座標・大きさの数値を書かない（ページ番号以外の数字がない）
    expect(t.replace(/1ページ目/g, '').replace(/右から\d+つ目/g, '')).not.toMatch(/[0-9０-９]/);
    expect(COMMON_INSTRUCTIONS).toContain('話者ID');
  });

  it('コマごとの服装（1.31.0）：服装のある人物だけ「・服装」の行に書き、目印に服を入れない指示がある', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const [big, left] = d.pages[pg].panelIds;
    const B = bbox(d.panels[big].points);
    const L = bbox(d.panels[left].points);
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハナ');
      const b = addCharacter(x, 'ソラ');
      const fa = addFigure(x, pg, { x: B.x + B.w * 0.8, y: B.y + B.h * 0.5 }, a);
      addFigure(x, pg, { x: B.x + B.w * 0.2, y: B.y + B.h * 0.5 }, b);
      x.figures[fa].outfit = 'パジャマ（水色のしましま上下）';
      addFigure(x, pg, { x: L.x + L.w / 2, y: L.y + L.h / 2 }, b);
    });
    const t = pageNotes(d, pg);
    expect(t).toContain('・服装：A（ハナ）＝パジャマ（水色のしましま上下）');
    expect(t).not.toContain('B（ソラ）＝パジャマ');
    expect(t.match(/・服装：/g)?.length).toBe(1); // 服装のないコマには書かない
    expect(COMMON_INSTRUCTIONS).toContain('【服装】');
    expect(COMMON_INSTRUCTIONS).not.toContain('耳、しっぽ、服など');
  });

  it('コマごとの視線（1.32.0）：見る相手のある人物だけ「・視線」の行に書き、正面を向かせない指示がある', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const [big, left] = d.pages[pg].panelIds;
    const B = bbox(d.panels[big].points);
    const L = bbox(d.panels[left].points);
    d = produce(d, (x) => {
      const a = addCharacter(x, 'パペットマン');
      const b = addCharacter(x, 'パペットマン（女の子Ver.）');
      const fa = addFigure(x, pg, { x: B.x + B.w * 0.8, y: B.y + B.h * 0.5 }, a);
      const fb = addFigure(x, pg, { x: B.x + B.w * 0.2, y: B.y + B.h * 0.5 }, b);
      x.figures[fa].lookAt = b;
      x.figures[fb].lookAt = 'reader';
      addFigure(x, pg, { x: L.x + L.w / 2, y: L.y + L.h / 2 }, b);
    });
    const t = pageNotes(d, pg);
    expect(t).toContain('・視線：A（パペットマン）→B（パペットマン（女の子Ver.））／B（パペットマン（女の子Ver.））→読者');
    expect(t.match(/・視線：/g)?.length).toBe(1); // 視線のないコマには書かない
    expect(COMMON_INSTRUCTIONS).toContain('【視線】');
    expect(COMMON_INSTRUCTIONS).not.toContain('目線や表情はテキストネームに従って');
  });

  it('ナレーションの吹き出しは「話者：なし（ナレーション）」と書き、未設定と区別する', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const B = bbox(d.panels[d.pages[pg].panelIds[0]].points);
    let nar = '';
    let unset = '';
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハナ');
      nar = addBubble(x, pg, { x: B.x + B.w * 0.8, y: B.y + B.h * 0.3 });
      unset = addBubble(x, pg, { x: B.x + B.w * 0.2, y: B.y + B.h * 0.3 });
      setSpeaker(x, nar, a);
      setSpeaker(x, nar, 'narration');
    });
    expect(d.bubbles[nar].speakerId).toBeNull();
    expect(speakerLabel(d, d.bubbles[nar]).kind).toBe('narration');
    const t = pageNotes(d, pg);
    expect(t).toContain('話者：なし（ナレーション）');
    expect(t).toContain('話者ID：未設定'); // もう一つは付け忘れのまま
    expect(COMMON_INSTRUCTIONS).toContain('ナレーション');
    // キャラを選び直すとナレーションは外れる
    const a = d.characters[0].id;
    d = produce(d, (x) => setSpeaker(x, nar, a));
    expect(d.bubbles[nar].narration).toBeUndefined();
    expect(pageNotes(d, pg)).not.toContain('ナレーション）');
    void unset;
  });

  it('テキストネームのひな形：シートと同じ位置の言葉・話者で、セリフは空欄', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const [big, left] = d.pages[pg].panelIds;
    const B = bbox(d.panels[big].points);
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハナ');
      const b1 = addBubble(x, pg, { x: B.x + B.w * 0.8, y: B.y + B.h * 0.3 });
      const b2 = addBubble(x, pg, { x: B.x + B.w * 0.2, y: B.y + B.h * 0.7 });
      setSpeaker(x, b1, a);
      setSpeaker(x, b2, 'narration');
      updateBubble(x, b2, { shape: 'rect', text: '古いセリフ' });
      x.panels[left].textName = '驚く';
    });
    const t = textNameTemplate(d, pg);
    console.log(t);
    const notes = pageNotes(d, pg);
    // シートの位置の言葉がひな形にも出る
    for (const m of notes.matchAll(/位置：([^／]+)／/g)) expect(t).toContain(`・${m[1]}の`);
    expect(t).toContain('（A）「」');
    expect(t).toContain('の四角（ナレーション）「」');
    expect(t).toContain('場所・時間帯：');
    expect(t).toContain('表情・しぐさ：');
    expect(t).toContain('演出・効果音：');
    expect(t).toContain('メモ：驚く');
    expect(t).not.toContain('古いセリフ');
  });

  it('人物の顔の向きを、画面から見た左右つきで書く', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't1'));
    let a = '', b = '';
    d = produce(d, (x) => {
      const c = addCharacter(x, 'ハナ');
      a = addFigure(x, pg, { x: 300, y: 800 }, c);
      b = addFigure(x, pg, { x: 700, y: 800 }, c);
      setView(x, a, 'side');
      setView(x, b, 'front');
      x.figures[a].flipX = true;
    });
    const t = pageNotes(d, pg);
    expect(t).toContain('顔の向き：横向き（画面の左を向く）');
    expect(t).toContain('顔の向き：正面');
    expect(t).not.toMatch(/正面（画面/);
  });

  it('見た目の目印は【キャラID】に書き、共通作画指示文は画風と白黒を指示する', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => {
      applyTemplate(x, pg, 't1');
      const a = addCharacter(x, 'ハナ');
      const b = addCharacter(x, 'ソラ');
      x.characters.find((c) => c.id === a)!.look = 'うさ耳、黒と白の髪';
      // 【キャラID】には、そのページに出てくるキャラだけが載る
      const P = bbox(x.panels[x.pages[pg].panelIds[0]].points);
      addFigure(x, pg, { x: P.x + P.w * 0.3, y: P.y + P.h * 0.5 }, a);
      addFigure(x, pg, { x: P.x + P.w * 0.7, y: P.y + P.h * 0.5 }, b);
    });
    const t = pageNotes(d, pg);
    expect(t).toContain('【キャラID】A＝ハナ（目印：うさ耳、黒と白の髪）／B＝ソラ\n');
    expect(COMMON_INSTRUCTIONS).toContain('白黒の漫画原稿');
    expect(COMMON_INSTRUCTIONS).toContain('名前から見た目・年齢・性別を想像しないでください');
  });

  it('このコマのひな形は、ページのひな形の同じコマの部分と同じ（メモ行は入れない）', () => {
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const big = d.pages[pg].panelIds[0];
    const B = bbox(d.panels[big].points);
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハナ');
      const b1 = addBubble(x, pg, { x: B.x + B.w * 0.8, y: B.y + B.h * 0.3 });
      setSpeaker(x, b1, a);
      x.panels[big].textName = 'メモです';
    });
    const one = panelTemplate(d, big);
    expect(one).not.toContain('メモ：');
    const page = textNameTemplate(d, pg);
    const blockLines = one.trim().split('\n');
    for (const l of blockLines) expect(page).toContain(l);
    expect(one).toContain('（A）「」');
  });
});

describe('参照画像は、出てくるキャラだけ', () => {
  it('ページに出てこないキャラは【キャラID】【参照画像】に入れない', async () => {
    const { charactersOnPages } = await import('../notes');
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't3-top'));
    const B = bbox(d.panels[d.pages[pg].panelIds[0]].points);
    let ids: string[] = [];
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハナ');
      const b = addCharacter(x, 'ソラ');
      const c = addCharacter(x, 'ミオ');
      ids = [a, b, c];
      addFigure(x, pg, { x: B.x + B.w * 0.5, y: B.y + B.h * 0.5 }, a);
      const bub = addBubble(x, pg, { x: B.x + B.w * 0.2, y: B.y + B.h * 0.3 });
      updateBubble(x, bub, { speakerId: c });
    });
    expect(charactersOnPages(d, [pg]).map((c) => c.id)).toEqual([ids[0], ids[2]]);
    const t = pageNotes(d, pg);
    expect(t).toContain('【キャラID】A＝ハナ／C＝ミオ');
    expect(t).toContain('【参照画像】ref-A＝ハナ／ref-C＝ミオ');
    expect(t).not.toContain('ソラ');
  });

  it('キャラが1人も出てこないページは、【キャラID】【参照画像】を書かない', async () => {
    const { charactersOnPages } = await import('../notes');
    let d = createProject('テスト作品');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => {
      addCharacter(x, 'ハナ');
    });
    expect(charactersOnPages(d, [pg])).toEqual([]);
    const t = pageNotes(d, pg);
    expect(t).not.toContain('【キャラID】');
    expect(t).not.toContain('【参照画像】');
  });
});
