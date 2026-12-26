// MANGA MASTER BASE から1ページずつ届くコマ割りの下書きを、同じ話の作品に足す（1.35.0）
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { migrateProject } from '../migrate';
import { originOf } from '../mmbLink';
import { altProject, conflictsOf, draftOriginOf, isNumbered, mergePages, sameEpisode } from '../mmbMerge';
import { buildMmbReturn } from '../mmbReturn';
import { nextStep } from '../nextStep';
import { notesFileName, pageNotes } from '../notes';
import { addBubble, addCharacter, addFigure, addPage, createProject, deletePage, duplicatePage, movePage, setDialogue, setSpeaker } from '../ops';
import { isGappy, pageNo, pageNos, setPageNo } from '../pageNo';
import type { ProjectDoc } from '../types';

const EP = { workId: 'wrk_1', workTitle: '架空の作品', episodeId: 'ep_1', episodeNumber: 1 };
const none = () => undefined;

/** MANGA MASTER BASE の下書きと同じ形：指定した番号のページだけの作品 */
function draft(nos: number[], names = ['ハル', 'ミオ']): ProjectDoc {
  return produce(createProject('架空の作品 第1話'), (d) => {
    const ids = names.map((n) => addCharacter(d, n));
    nos.slice(1).forEach(() => addPage(d, '9:16', 't2-v'));
    nos.forEach((n, i) => {
      const pg = d.pageOrder[i];
      d.pages[pg].no = n;
      for (const c of ids) addFigure(d, pg, { x: 500, y: 600 }, c);
      const b = addBubble(d, pg, { x: 300, y: 300 });
      setSpeaker(d, b, ids[0]);
      setDialogue(d, b, `${n}ページのセリフ`);
    });
    d.mmb = { ...EP };
  });
}
const lines = (d: ProjectDoc, n: number) => {
  const pg = d.pageOrder[pageNos(d).indexOf(n)];
  return Object.values(d.bubbles).filter((b) => b.pageId === pg).map((b) => b.dialogue);
};
/** どのIDも、本当にあるものを指しているか */
function sound(d: ProjectDoc) {
  migrateProject(JSON.parse(JSON.stringify(d)));
  const els = new Set([...Object.keys(d.figures), ...Object.keys(d.bubbles), ...Object.keys(d.parts)]);
  expect(new Set(d.pageOrder)).toEqual(new Set(Object.keys(d.pages)));
  for (const [id, p] of Object.entries(d.pages)) {
    expect(p.id).toBe(id);
    for (const x of p.panelIds) expect(d.panels[x].pageId).toBe(id);
    for (const x of p.layerOrder) expect(els.has(x)).toBe(true);
  }
  for (const [id, p] of Object.entries(d.panels)) {
    expect(p.id).toBe(id);
    expect(d.pages[p.pageId].panelIds).toContain(id);
    for (const m of p.memberIds) expect(els.has(m)).toBe(true);
  }
  const chars = new Set(d.characters.map((c) => c.id));
  for (const f of Object.values(d.figures)) {
    expect(d.pages[f.pageId]).toBeTruthy();
    if (f.characterId) expect(chars.has(f.characterId)).toBe(true);
  }
  for (const b of Object.values(d.bubbles)) if (b.speakerId) expect(chars.has(b.speakerId)).toBe(true);
  expect(new Set(d.characters.map((c) => c.label)).size).toBe(d.characters.length);
}

describe('話のページ番号', () => {
  it('番号の無い作品（今までの作品）は 1・2・3… のまま', () => {
    const d = produce(createProject('x'), (x) => void (addPage(x, '9:16', 't1'), addPage(x, '9:16', 't1')));
    expect(pageNos(d)).toEqual([1, 2, 3]);
    expect(isGappy(d)).toBe(false);
    const moved = produce(d, (x) => movePage(x, x.pageOrder[0], 1));
    expect(moved.pageOrder.every((id) => moved.pages[id].no === undefined)).toBe(true);
  });
  it('3・5ページだけの作品は P3・P5。足すと次の番号、消しても残りの番号は変わらない', () => {
    const d = draft([3, 5]);
    expect(pageNos(d)).toEqual([3, 5]);
    const added = produce(d, (x) => void addPage(x, '9:16', 't1'));
    expect(pageNos(added)).toEqual([3, 5, 6]);
    expect(pageNos(produce(added, (x) => deletePage(x, x.pageOrder[0])))).toEqual([5, 6]);
    const dup = produce(d, (x) => void duplicatePage(x, x.pageOrder[0]));
    expect(pageNos(dup)).toEqual([3, 4, 5]);
  });
  it('前後に動かすと、番号は場所に残り、中身が入れ替わる', () => {
    const d = draft([3, 5]);
    const m = produce(d, (x) => movePage(x, x.pageOrder[1], -1));
    expect(pageNos(m)).toEqual([3, 5]);
    expect(lines(m, 3)).toEqual(['5ページのセリフ']);
  });
  it('古い版で並べ替えられて番号が前後していても、小さい順で重ならない', () => {
    const d = produce(draft([3, 5, 6]), (x) => void x.pageOrder.reverse());
    expect(pageNos(d)).toEqual([3, 5, 6]);
    const bad = produce(draft([2, 2, 4]), (x) => void (x.pages[x.pageOrder[2]].no = -1));
    expect(pageNos(bad)).toEqual([2, 3, 4]);
  });
  it('番号を変えると、その順に並ぶ。使っている番号には変えられない', () => {
    let ok = false;
    const d = produce(draft([1, 2]), (x) => void (ok = setPageNo(x, x.pageOrder[0], 4)));
    expect(ok).toBe(true);
    expect(pageNos(d)).toEqual([2, 4]);
    expect(lines(d, 4)).toEqual(['1ページのセリフ']);
    produce(d, (x) => void (ok = setPageNo(x, x.pageOrder[0], 4)));
    expect(ok).toBe(false);
  });
  it('資料・案内・送り返しも、話のページ番号になる', () => {
    const d = draft([3]);
    expect(pageNotes(d, d.pageOrder[0])).toContain('3ページ目');
    expect(notesFileName(pageNo(d, d.pageOrder[0]))).toBe('page-003-notes.txt');
    const two = draft([3, 7]);
    const f = buildMmbReturn(two, two.pageOrder.map((pageId) => ({ pageId, fileName: 'x.png', dataUrl: 'data:image/png;base64,AA' })));
    expect(f.pages.map((p) => p.page)).toEqual([3, 7]);
    const empty = produce(draft([4]), (x) => {
      for (const id of [...x.pages[x.pageOrder[0]].panelIds]) delete x.panels[id];
      x.pages[x.pageOrder[0]].panelIds = [];
    });
    expect(nextStep(empty).title).toContain('P4');
  });
});

describe('同じ話の作品に足す', () => {
  it('3ページ目 → 1ページ目 の順に届いても、1つの作品に正しい順で入る。人物・話者も同じキャラにつながる', () => {
    const a = draft([3]);
    const r = mergePages(a, draft([1]), EP);
    expect(r).toMatchObject({ added: [1], replaced: [] });
    expect(r.doc.id).toBe(a.id);
    expect(pageNos(r.doc)).toEqual([1, 3]);
    expect(lines(r.doc, 1)).toEqual(['1ページのセリフ']);
    expect(lines(r.doc, 3)).toEqual(['3ページのセリフ']);
    expect(r.doc.characters.map((c) => c.name)).toEqual(['ハル', 'ミオ']);
    const pg = r.doc.pageOrder[0];
    expect(Object.values(r.doc.figures).filter((f) => f.pageId === pg).map((f) => f.characterId)).toEqual(a.characters.map((c) => c.id));
    sound(r.doc);
    expect(pageNos(a)).toEqual([3]); // もとの作品は書きかえない
  });
  it('同じページは、選ばれなければ今の中身を守り、選ばれたときだけ置きかえる（ページのIDは残り、下敷きが付いたまま）', () => {
    const base = produce(draft([1, 2]), (d) => void Object.values(d.bubbles).forEach((b) => (b.dialogue = '直したセリフ')));
    const inc = draft([2, 3]);
    expect(conflictsOf(base, inc)).toEqual([2]);
    const keep = mergePages(base, inc, EP);
    expect(keep).toMatchObject({ added: [3], replaced: [] });
    expect(lines(keep.doc, 2)).toEqual(['直したセリフ']);
    const rep = mergePages(base, inc, EP, [2]);
    expect(rep).toMatchObject({ added: [3], replaced: [2] });
    expect(lines(rep.doc, 1)).toEqual(['直したセリフ']);
    expect(lines(rep.doc, 2)).toEqual(['2ページのセリフ']);
    expect(rep.doc.pageOrder[1]).toBe(base.pageOrder[1]);
    sound(keep.doc);
    sound(rep.doc);
  });
  it('同じファイルをもう一度足しても（中のIDが同じでも）、部品がまざらない', () => {
    const a = draft([1]);
    const again = JSON.parse(JSON.stringify(a)) as ProjectDoc;
    const r = mergePages(a, produce(again, (d) => void (d.pages[d.pageOrder[0]].no = 2)), EP);
    expect(pageNos(r.doc)).toEqual([1, 2]);
    expect(Object.keys(r.doc.figures)).toHaveLength(4);
    sound(r.doc);
  });
  it('別に残す：重なったページだけの作品にし、あとから届くページの足し先にはしない', () => {
    const inc = draft([2, 3]);
    const alt = altProject(inc, [2], EP, '架空の作品 第1話');
    expect(alt.id).not.toBe(inc.id);
    expect(alt.name).toBe('架空の作品 第1話（P2 別の案）');
    expect(pageNos(alt)).toEqual([2]);
    sound(alt);
    const base = draft([1, 2]);
    expect(sameEpisode([alt, base], 'ep_1', (d) => originOf(d, {})).map((d) => d.id)).toEqual([base.id]);
    expect(originOf(alt, {})?.episodeId).toBe('ep_1'); // 送り返す先は分かる
  });
  it('キャラは名前で合わせる。作品のほうの記号は変えず、新しい人には空いている記号を付ける', () => {
    const base = draft([1], ['ミオ']); // A＝ミオ
    const r = mergePages(base, draft([2], ['ハル', 'ミオ']), EP); // 届いたほうは A＝ハル・B＝ミオ
    expect(r.doc.characters.map((c) => `${c.label}:${c.name}`)).toEqual(['A:ミオ', 'B:ハル']);
    sound(r.doc);
  });
  it('番号の無い古い作品に足すと、今の並びを番号にしてから足す', () => {
    const old = produce(createProject('古い'), (d) => void addPage(d, '9:16', 't1'));
    const r = mergePages(old, draft([4]), EP);
    expect(pageNos(r.doc)).toEqual([1, 2, 4]);
    expect(r.doc.mmb).toEqual(EP);
    sound(r.doc);
  });
  it('どの話かは episodeId で見分ける。前の版で受け取った作品は、端末の控えから分かる', () => {
    const old = createProject('前の版で受け取った作品');
    const other = produce(draft([1]), (d) => void (d.mmb!.episodeId = 'ep_2'));
    const find = (docs: ProjectDoc[]) => sameEpisode(docs, 'ep_1', (d) => originOf(d, { [old.id]: EP })).map((d) => d.id);
    expect(find([old, other, createProject('関係ない作品')])).toEqual([old.id]);
    expect(sameEpisode([old], 'ep_1', none)).toEqual([]);
  });
  it('MANGA MASTER BASE の下書きだけを足す対象にする（バックアップ・前の版の下書きは今までの道へ）', () => {
    const d = draft([2]);
    expect(draftOriginOf({ app: 'manga-name-tool', from: 'manga-master-base', project: d }, d)).toEqual(EP);
    expect(draftOriginOf({ app: 'manga-name-tool', project: d }, d)).toBeNull();
    const old = createProject('x');
    expect(draftOriginOf({ from: 'manga-master-base', project: old }, old)).toBeNull();
    expect(isNumbered(d)).toBe(true);
    expect(isNumbered(old)).toBe(false);
  });
});
