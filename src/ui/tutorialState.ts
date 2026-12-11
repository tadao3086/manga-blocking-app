// チュートリアル中の作品・コース・今の手順、終わったコース（この端末だけに保存。作品データは変えない）
import type { CourseId } from '../core/lessons';

const KEY = 'mnt-tutorial';
const DONE = 'mnt-tutorial-done';

export interface TutorialState {
  projectId: string;
  /** 1.6.0 の見本チュートリアルは course なし＝'sample' */
  course?: CourseId;
  step: number;
}

export function loadTutorial(): TutorialState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as TutorialState) : null;
  } catch {
    return null;
  }
}

export function isTutorialProject(projectId: string): boolean {
  return loadTutorial()?.projectId === projectId;
}

export function saveTutorial(s: TutorialState | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* 保存できない環境では、この画面の間だけ */
  }
  window.dispatchEvent(new Event('mnt-tutorial-change'));
}

export function onTutorialChange(fn: () => void): () => void {
  window.addEventListener('mnt-tutorial-change', fn);
  return () => window.removeEventListener('mnt-tutorial-change', fn);
}

export function loadDoneCourses(): Set<CourseId> {
  try {
    return new Set(JSON.parse(localStorage.getItem(DONE) ?? '[]') as CourseId[]);
  } catch {
    return new Set();
  }
}

export function markCourseDone(id: CourseId) {
  const s = loadDoneCourses();
  s.add(id);
  try {
    localStorage.setItem(DONE, JSON.stringify([...s]));
  } catch {
    /* なし */
  }
}
