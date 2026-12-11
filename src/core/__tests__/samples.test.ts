import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_PROJECT_FILES, isSampleProject, sampleFromRaw } from '../samples';
import { pageNotes } from '../notes';

const load = (p: string) => JSON.parse(readFileSync('public' + p, 'utf8'));

describe('サンプル作品', () => {
  it('2作品とも読めて、サンプルの印と新しいIDが付く', () => {
    const [a, b] = SAMPLE_PROJECT_FILES.map((p) => sampleFromRaw(load(p), 1000));
    expect(a.name).toContain('空とぶ配達便');
    expect(a.pageOrder.length).toBe(4);
    expect(b.name).toContain('てんてこ舞い');
    expect(b.pageOrder.length).toBe(1);
    expect(b.pages[b.pageOrder[0]].panelIds.length).toBe(5);
    for (const d of [a, b]) {
      expect(isSampleProject(d)).toBe(true);
      expect(d.characters.length).toBeGreaterThanOrEqual(2);
      expect(Object.values(d.figures).every((f) => f.characterId)).toBe(true);
      expect(Object.values(d.bubbles).some((x) => x.dialogue)).toBe(true);
    }
    expect(pageNotes(b, b.pageOrder[0])).toContain('いつから');
    const a2 = sampleFromRaw(load(SAMPLE_PROJECT_FILES[0]));
    expect(a2.id).not.toBe(a.id);
  });
  it('自分の作品には印がない', () => {
    expect(isSampleProject({})).toBe(false);
  });
});
