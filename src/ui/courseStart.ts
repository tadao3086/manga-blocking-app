// コースを始める（練習用の作品を作って、編集画面へ）
import type { Course } from '../core/lessons';
import { saveProject } from '../storage/db';
import { navigate } from './router';
import { saveTutorial } from './tutorialState';

export async function startCourse(c: Course) {
  if (!c.create) return;
  const doc = c.create();
  await saveProject(doc);
  saveTutorial({ projectId: doc.id, course: c.id, step: 0 });
  if (c.start === 'project') navigate({ name: 'project', projectId: doc.id });
  else navigate({ name: 'editor', projectId: doc.id, pageId: doc.pageOrder[0] });
}
