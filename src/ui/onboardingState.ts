// はじめての案内・おすすめのコース・お知らせを見たか（この端末だけに保存）
import type { CourseId } from '../core/lessons';

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* なし */
  }
};

export const welcomeDone = () => get('mnt-welcome-done') === '1';
export const setWelcomeDone = () => set('mnt-welcome-done', '1');
export const loadRecommend = () => (get('mnt-recommend') as CourseId | null) ?? null;
export const saveRecommend = (id: CourseId) => set('mnt-recommend', id);
export const loadNewsSeen = () => get('mnt-news-seen');
export const saveNewsSeen = (v: string) => set('mnt-news-seen', v);
