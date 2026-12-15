// CHARACTER BASE から貼り付けてキャラ登録（1.21.0）
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { CB_BEGIN, CB_END, lookFrom, parseCbHandoff, registerCbCharacters } from '../cbHandoff';
import { addCharacter, createProject, updateCharacter } from '../ops';

const S = (id: string, characterId: string, fieldKey: string, value: string, extra: Record<string, unknown> = {}) => ({ id, characterId, variantId: null, worldId: null, fieldKey, value, status: 'confirmed', locked: false, ...extra });
const payload = {
  app: 'CHARACTER BASE', kind: 'handoff', handoffVersion: 1, formatVersion: 2, appVersion: '1.4.0', exportedAt: 1,
  stores: {
    characters: [{ id: 'c1', name: '架空のハナ' }, { id: 'c2', name: '架空のレン' }, { id: 'c3', name: '別作品の子' }],
    works: [{ id: 'w1', title: '架空の作品' }, { id: 'w2', title: 'キャストなし' }],
    work_characters: [{ id: 'r1', workId: 'w1', characterId: 'c2', role: '' }, { id: 'r2', workId: 'w1', characterId: 'c1', role: '' }],
    character_settings: [
      S('s1', 'c1', 'hairColor', 'ピンク。毛先だけ白い'),
      S('s2', 'c1', 'outfit', 'セーラー服、赤いリボン'),
      S('s3', 'c1', 'hairColor', '金色', { variantId: 'v1' }),
      S('s4', 'c1', 'personality', 'やさしい'),
    ],
  },
};
const text = `【CHARACTER BASE からの受け渡し】キャラ3人分\n${CB_BEGIN}\n${JSON.stringify(payload)}\n${CB_END}\n`;

describe('CHARACTER BASE からの受け渡し', () => {
  it('作品ごとのキャスト（並び順どおり）と、基本の外見から作った見た目の目印を読む', () => {
    const d = parseCbHandoff(text);
    expect(d.works.map((w) => w.title)).toEqual(['架空の作品']); // キャストのない作品は出さない
    expect(d.works[0].characterIds).toEqual(['c2', 'c1']);
    expect(d.characters.find((c) => c.id === 'c1')!.look).toBe('髪：ピンク'); // 1.31.0：服は目印に入れない（コマごとの服装で伝える）
  });

  it('「作画時に必ず維持する特徴」があれば目印の先頭に置き、基本衣装は入れない（1.31.0）', () => {
    const rows = [S('m1', 'c9', 'mustKeep', '丸メガネ\n頭のてっぺんの寝ぐせ'), S('m2', 'c9', 'outfit', 'ワイシャツと黄色いエプロン'), S('m3', 'c9', 'hairColor', '黒')];
    expect(lookFrom(rows, 'c9')).toBe('丸メガネ／頭のてっぺんの寝ぐせ／髪：黒');
  });

  it('目印は派生デザイン・外見以外の項目を使わない。何も無ければ空', () => {
    expect(lookFrom(payload.stores.character_settings, 'c2')).toBe('');
  });

  it('前後に文字があっても読める。目印の行が無い・途中が欠けたときは分かりやすく断る', () => {
    expect(parseCbHandoff('メモ\n' + text + '\nおわり').characters.length).toBe(3);
    expect(() => parseCbHandoff('ただの文')).toThrow('キャラをコピー');
    expect(() => parseCbHandoff(`${CB_BEGIN}\n{"app":"CHARA\n${CB_END}`)).toThrow('欠けている');
  });

  it('登録：A・B…の順に新しく作り、同じ名前のキャラは作らず、目印が空なら入れる', () => {
    let doc = createProject('テスト作品');
    doc = produce(doc, (x) => {
      const id = addCharacter(x, '架空のレン');
      updateCharacter(x, id, { look: '' });
    });
    const d = parseCbHandoff(text);
    let r = { added: 0, updated: 0 };
    const doc2 = produce(doc, (x) => {
      r = registerCbCharacters(x, d.characters.filter((c) => c.id !== 'c3'));
    });
    expect(r).toEqual({ added: 1, updated: 0 });
    expect(doc2.characters.map((c) => `${c.label}:${c.name}`)).toEqual(['A:架空のレン', 'B:架空のハナ']);
    expect(doc2.characters[1].look).toBe('髪：ピンク／服：セーラー服');
  });
});
