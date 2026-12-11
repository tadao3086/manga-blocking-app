// チュートリアルのボタンの行き先と、お手本の作品を開く処理（帯とコーチマークで共通）
import type { LessonGo } from '../core/lessons';
import { TUTORIAL_SAMPLE_PROJECT, tutorialPanels } from '../core/tutorial';
import type { ProjectDoc } from '../core/types';
import { readProjectFile, saveImported } from './backup';
import { setIntent } from './navIntent';
import { navigate } from './router';

/** 行き先へ移る。コマがまだないときは false（先にコマ割りが必要） */
export function runLessonGo(doc: ProjectDoc, g: LessonGo): boolean {
  const pageId = doc.pageOrder[0];
  if (!pageId) return false;
  if (g.kind === 'export') {
    navigate({ name: 'export', projectId: doc.id });
    return true;
  }
  if (g.kind === 'project') {
    navigate({ name: 'project', projectId: doc.id });
    return true;
  }
  if (g.kind === 'template') {
    setIntent({ kind: 'template', pageId });
    navigate({ name: 'editor', projectId: doc.id, pageId });
    return true;
  }
  if (g.kind === 'panel') {
    const panelId = tutorialPanels(doc)[g.index];
    if (!panelId) return false;
    navigate({ name: 'panel', projectId: doc.id, pageId, panelId });
    return true;
  }
  navigate({ name: 'editor', projectId: doc.id, pageId });
  return true;
}

/** お手本の作品をコピーして作品一覧に入れ、開く */
export async function openSampleProject(): Promise<boolean> {
  try {
    const res = await fetch(TUTORIAL_SAMPLE_PROJECT);
    const file = new File([await res.text()], 'sample.json', { type: 'application/json' });
    const sample = await readProjectFile(file);
    const saved = await saveImported(sample, 'copy');
    navigate({ name: 'project', projectId: saved.id });
    return true;
  } catch {
    return false;
  }
}
