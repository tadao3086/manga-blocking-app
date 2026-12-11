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
