import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { buildMmbReturn, mmbReturnFileName, MMB_RETURN_FORMAT } from '../mmbReturn';
import { COMMON_INSTRUCTIONS } from '../notes';
import { addCharacter, addFigure, addPage, createProject } from '../ops';

describe('MANGA MASTER BASE へ送るファイル', () => {
  it('全ページの画像とChatGPTに貼る文章（共通作画指示文＋そのページの補助情報シート）を、ページ順にまとめる', () => {
    let d = createProject('テスト 第1話');
    d = produce(d, (x) => {
      const a = addCharacter(x, 'ハル');
      addPage(x, '9:16', 't2-v');
      addFigure(x, x.pageOrder[1], { x: 500, y: 600 }, a);
    });
    const imgs = d.pageOrder.map((pid, i) => ({ pageId: pid, fileName: `page-00${i + 1}-full.png`, dataUrl: `data:image/png;base64,AAA${i}` }));
    const f = buildMmbReturn(d, imgs, new Date('2026-12-05T00:00:00Z'));
    expect(f.format).toBe(MMB_RETURN_FORMAT);
    expect(f.project.name).toBe('テスト 第1話');
    expect(f.pages.map((p) => p.page)).toEqual([1, 2]);
    expect(f.pages[1].image).toBe('data:image/png;base64,AAA1');
    expect(f.pages[0].text.startsWith(COMMON_INSTRUCTIONS.split('\n')[0])).toBe(true);
    expect(f.pages[0].text).toContain('1ページ目（画像ネーム：page-001-full.png）');
    expect(f.pages[1].text).toContain('2ページ目（画像ネーム：page-002-full.png）');
    expect(f.pages[1].text).toContain('A（ハル）');
    expect(f.pages[0].text).not.toContain('2ページ目');
    expect(mmbReturnFileName(d)).toBe('テスト_第1話_MANGA-MASTER-BASEへ.json');
  });

  it('画像が足りないページがあれば作らない', () => {
    const d = createProject('x');
    expect(() => buildMmbReturn(d, [])).toThrow(/P1/);
  });
});

describe('MANGA MASTER BASE のファイルをまちがって読み込んだとき', () => {
  it('どこで開けばいいかを案内する', async () => {
    const { migrateProject } = await import('../migrate');
    expect(() => migrateProject({ format: 'mmb-name-return', version: 1, project: { id: 'x', name: 'y' }, pages: [] })).toThrow(/MANGA MASTER BASE の話の画面/);
    expect(() => migrateProject({ format: 'mmb-name-draft', version: 1, pages: [] })).toThrow(/受信箱/);
  });
});

import { splitByPage } from '../mmbReturn';
describe('MANGA MASTER BASE へページごとに送る', () => {
  it('1ページずつのファイルに分ける（中身・番号はそのまま）', () => {
    const f = { format: 'mmb-name-return' as const, version: 1 as const, app: 'manga-name-tool' as const, appVersion: 'x', exportedAt: 't', project: { id: 'p', name: '架空' }, pages: [1, 2, 3].map((page) => ({ page, image: `data:image/png;base64,AA${page}`, text: `t${page}` })) };
    const parts = splitByPage(f);
    expect(parts.map((p) => p.pages.map((x) => x.page))).toEqual([[1], [2], [3]]);
    expect(parts[1].pages[0].text).toBe('t2');
    expect(parts[2].project.name).toBe('架空');
  });
});
