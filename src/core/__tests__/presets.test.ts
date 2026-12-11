// 作画AIのプリセット（1.20.0）
import { describe, expect, it } from 'vitest';
import { COMMON_INSTRUCTIONS, DRAW_AIS, NB3_FIX_TEMPLATE, instructionsFor } from '../notes';

describe('作画AIのプリセット', () => {
  it('ChatGPT Image 2.6 はこれまでと同じ指示文', () => {
    expect(instructionsFor('chatgpt')).toBe(COMMON_INSTRUCTIONS);
  });
  it('Nano Banana 3 は前置き（画像の見分け方・同じ人物・1枚で出す）＋同じ決まり', () => {
    const t = instructionsFor('nb3');
    expect(t.startsWith('【Gemini（Nano Banana 3）への作画依頼】')).toBe(true);
    expect(t).toContain('「ref-」で始まるものはキャラクター参照画像');
    expect(t).toContain('レイヤーに分けたり、背景を透明にしたりしないでください');
    expect(t.endsWith(COMMON_INSTRUCTIONS)).toBe(true);
  });
  it('選べるのは2つ。「いつもの形」という文言は使わない', () => {
    expect(DRAW_AIS.map((x) => x.id)).toEqual(['chatgpt', 'nb3']);
    expect(JSON.stringify(DRAW_AIS)).not.toContain('いつもの');
    expect(NB3_FIX_TEMPLATE).toContain('ほかのコマ・人物・吹き出し・セリフは変えない');
  });
});
