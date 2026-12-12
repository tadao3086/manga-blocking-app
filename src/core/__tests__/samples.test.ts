import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_PROJECT_FILES, isSampleProject, sampleFromRaw } from '../samples';
import { pageNotes } from '../notes';

const load = (p: string) => JSON.parse(readFileSync('public' + p, 'utf8'));

describe('サンプル作品', () => {
  it('「作る側へ」が読めて、サンプルの印と新しいIDが付く', () => {
    expect(SAMPLE_PROJECT_FILES).toHaveLength(1);
    const a = sampleFromRaw(load(SAMPLE_PROJECT_FILES[0]), 1000);
    expect(a.name).toContain('作る側へ');
    expect(a.pageOrder.length).toBe(1);
    expect(a.pages[a.pageOrder[0]].panelIds.length).toBe(4);
    expect(isSampleProject(a)).toBe(true);
    expect(a.characters.map((c) => c.name)).toEqual(['わたし']);
    expect(Object.values(a.figures).every((f) => f.characterId)).toBe(true);
    expect(pageNotes(a, a.pageOrder[0])).toContain('作る側に行く');
    const a2 = sampleFromRaw(load(SAMPLE_PROJECT_FILES[0]));
    expect(a2.id).not.toBe(a.id);
  });
  it('自分の作品には印がない', () => {
    expect(isSampleProject({})).toBe(false);
  });
});

describe('最初から登録されているキャラ', () => {
  it('新しい作品には、パペットマン2人が A・B で入り、二重には入らない', async () => {
    const { createProject } = await import('../ops');
    const { addDefaultPuppets } = await import('../puppets');
    const d = addDefaultPuppets(createProject('テスト'));
    expect(d.characters.map((c) => `${c.label}${c.name}`)).toEqual(['Aパペットマン', 'Bパペットマン（女の子Ver.）']);
    expect(d.characters.every((c) => c.look && c.look.length <= 80)).toBe(true);
    expect(addDefaultPuppets(d).characters).toHaveLength(2);
  });
});

describe('古い版のサンプル', () => {
  it('てんてこ舞い・空とぶ配達便だけを古いサンプルとして選び、今のサンプルと自分の作品は残す', async () => {
    const { oldSampleProjects } = await import('../samples');
    const docs = [
      { name: 'てんてこ舞い 第1話（サンプル）', isSample: true },
      { name: '空とぶ配達便 第1話（サンプル）', isSample: true },
      { name: '作る側へ 第1話（サンプル）', isSample: true },
      { name: 'てんてこ舞い（自分で作った）', isSample: false },
    ];
    expect(oldSampleProjects(docs).map((d) => d.name)).toEqual(['てんてこ舞い 第1話（サンプル）', '空とぶ配達便 第1話（サンプル）']);
  });
});
