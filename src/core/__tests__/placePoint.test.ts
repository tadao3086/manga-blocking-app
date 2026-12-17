// 新しく置く素材の入れる先（1.23.2）：コマ拡大中は、いま開いているコマに入れる
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { bbox } from '../geometry';
import { addFigure, applyTemplate, createProject, placePoint, placeTarget } from '../ops';

function fourRows() {
  let d = createProject('テスト作品');
  const pg = d.pageOrder[0];
  d = produce(d, (x) => applyTemplate(x, pg, 't4-v'));
  const ids = [...d.pages[pg].panelIds].sort((a, b) => bbox(d.panels[a].points).y - bbox(d.panels[b].points).y);
  return { d, pg, ids };
}
const mid = (d: ReturnType<typeof fourRows>['d'], id: string) => {
  const b = bbox(d.panels[id].points);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
};

describe('新しく置く素材の入れる先', () => {
  it('コマ拡大中、画面のまん中が別のコマでも、いま開いているコマに入る', () => {
    const { d, pg, ids } = fourRows();
    const open = ids[3]; // 最下段を開いている
    const screenMid = mid(d, ids[2]); // 画面のまん中はまだ3段目（移動の途中など）
    const p = placePoint(d, pg, screenMid, open);
    expect(placeTarget(d, pg, p)).toBe(open);
    let fid = '';
    const d2 = produce(d, (x) => {
      fid = addFigure(x, pg, p, null);
    });
    expect(d2.figures[fid].panelId).toBe(open);
  });

  it('コマ拡大中、画面のまん中が開いているコマの中なら、その位置のまま', () => {
    const { d, pg, ids } = fourRows();
    const m = mid(d, ids[0]);
    const at = { x: m.x + 10, y: m.y };
    expect(placePoint(d, pg, at, ids[0])).toEqual(at);
  });

  it('ページ全体の編集では、今までどおり画面のまん中', () => {
    const { d, pg, ids } = fourRows();
    const m = mid(d, ids[2]);
    expect(placePoint(d, pg, m, null)).toEqual(m);
    expect(placeTarget(d, pg, placePoint(d, pg, m, null))).toBe(ids[2]);
  });
});
