import { readFileSync } from 'node:fs';
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { migrateProject } from '../migrate';
import { applyTemplate } from '../ops';
import { createTutorialProject, TUTORIAL_STEPS, tutorialPanels } from '../tutorial';

describe('チュートリアル', () => {
  it('練習用の作品は 9:16・キャラ2人（A：DAOちゃん／B：そうた）', () => {
    const d = createTutorialProject();
    expect(d.pages[d.pageOrder[0]].aspectId).toBe('9:16');
    expect(d.characters.map((c) => `${c.label}${c.name}`)).toEqual(['ADAOちゃん', 'Bそうた']);
    expect(TUTORIAL_STEPS[0].done(d)).toBe(false);
  });

  it('テンプレート「1＋2＋1＋1」で1つ目の手順ができる', () => {
    let d = createTutorialProject();
    d = produce(d, (x) => applyTemplate(x, x.pageOrder[0], 't5-c'));
    expect(tutorialPanels(d)).toHaveLength(5);
    expect(TUTORIAL_STEPS[0].done(d)).toBe(true);
    expect(TUTORIAL_STEPS[1].done(d)).toBe(false);
  });

  it('お手本の作品は、最後の手順以外すべて「できた」になる', () => {
    const raw = JSON.parse(readFileSync(new URL('../../../public/samples/sample2-project.json', import.meta.url), 'utf8'));
    const d = migrateProject(raw);
    const results = TUTORIAL_STEPS.map((s) => s.done(d));
    expect(results.slice(0, -1)).toEqual(results.slice(0, -1).map(() => true));
  });
});
