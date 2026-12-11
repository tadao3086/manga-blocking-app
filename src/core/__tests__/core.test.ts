import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { panelLabels } from '../labels';
import { migrateProject } from '../migrate';
import { POSES } from '../poses';
import { addFigure, addPage, applyTemplate, changeAspect, createProject, deletePage, deletePanel, duplicatePage, movePanel, movePage } from '../ops';
import type { ProjectDoc } from '../types';

const labelsOf = (doc: ProjectDoc, pageId: string) =>
  doc.pages[pageId].panelIds.map((id) => panelLabels(doc.pages[pageId].panelIds.map((i) => doc.panels[i])).get(id));

import { JOINT_NAMES, jointDrag, jointPoints, pageToLocal, localToPage } from '../figureModel';
import { readingOrder } from '../labels';
import { jointsFor } from '../poses';

describe('関節・読み順', () => {
  it('関節の点を今の位置に置くと角度が変わらない', () => {
    for (const preset of ['run', 'sit-chair', 'bow']) {
      const j = jointsFor(preset, 'side');
      const pts = jointPoints('side', j);
      for (const n of JOINT_NAMES) {
        const patch = jointDrag('side', j, n, pts[n].p);
        for (const [k, v] of Object.entries(patch)) expect(Math.abs(((v - (j as never)[k] + 540) % 360) - 180)).toBeLessThan(0.01);
      }
    }
  });
  it('ページ座標とローカル座標の往復', () => {
    const f = { x: 100, y: 50, scale: 0.7, rotation: 33, flipX: true };
    const p = localToPage(f, { x: 12, y: -40 });
    const q = pageToLocal(f, p);
    expect(q.x).toBeCloseTo(12);
    expect(q.y).toBeCloseTo(-40);
  });
  it('読み順は右上から左下', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't4-grid'));
    const ids = d.pages[pg].panelIds; // テンプレートは左→右で作られる
    const order = readingOrder(ids.map((i) => d.panels[i]));
    expect(order).toEqual([ids[1], ids[0], ids[3], ids[2]]);
  });
});

describe('core', () => {
  it('作品作成：4コマの1ページ', () => {
    const d = createProject('t');
    expect(d.pageOrder.length).toBe(1);
    expect(d.pages[d.pageOrder[0]].panelIds.length).toBe(4);
  });
  it('immer上で複製・削除・並べ替え', () => {
    let d = createProject('t');
    const p1 = d.pageOrder[0];
    d = produce(d, (x) => void duplicatePage(x, p1));
    expect(d.pageOrder.length).toBe(2);
    const p2 = d.pageOrder[1];
    expect(d.pages[p2].panelIds.every((id) => !d.pages[p1].panelIds.includes(id))).toBe(true);
    expect(d.pages[p2].panelIds.every((id) => d.panels[id].pageId === p2)).toBe(true);
    d = produce(d, (x) => movePage(x, p2, -1));
    expect(d.pageOrder[0]).toBe(p2);
    d = produce(d, (x) => deletePage(x, p2));
    expect(d.pageOrder).toEqual([p1]);
    expect(Object.keys(d.panels).length).toBe(4);
  });
  it('コマ移動で所属要素も動く', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const pid = d.pages[pg].panelIds[0];
    d = produce(d, (x) => {
      const id = addFigure(x, pg, { x: 0, y: 0 }, null);
      x.figures.f1 = { ...x.figures[id], id: 'f1', panelId: pid, x: 100, y: 100 };
      delete x.figures[id];
      x.panels[pid].memberIds.push('f1');
      movePanel(x, pid, 10, 20);
    });
    expect(d.figures.f1.x).toBe(110);
    expect(d.figures.f1.y).toBe(120);
    d = produce(d, (x) => deletePanel(x, pid));
    expect(d.figures.f1.panelId).toBe(null);
  });
  it('比率変更で中身は変わらない', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    const before = JSON.stringify(d.panels);
    d = produce(d, (x) => changeAspect(x, pg, '1:1'));
    expect(d.pages[pg].height).toBe(1000);
    expect(JSON.stringify(d.panels)).toBe(before);
  });
  it('位置ラベル（暫定）', () => {
    let d = createProject('t');
    const pg = d.pageOrder[0];
    d = produce(d, (x) => applyTemplate(x, pg, 't5-a'));
    console.log('5コマ', labelsOf(d, pg));
    d = produce(d, (x) => applyTemplate(x, pg, 't4-grid'));
    console.log('2x2', labelsOf(d, pg));
    d = produce(d, (x) => applyTemplate(x, pg, 't4-v'));
    console.log('4段', labelsOf(d, pg));
    d = produce(d, (x) => applyTemplate(x, pg, 't6-b'));
    console.log('6b', labelsOf(d, pg));
    d = produce(d, (x) => void addPage(x, 'manuscript', 't3-top'));
    console.log('3top', labelsOf(d, d.pageOrder[1]));
    const all = labelsOf(d, pg);
    expect(new Set(all).size).toBe(all.length);
  });
  it('バックアップの読み込み検証', () => {
    const d = createProject('t');
    const back = migrateProject(JSON.parse(JSON.stringify({ app: 'manga-name-tool', project: d })));
    expect(back.id).toBe(d.id);
    expect(() => migrateProject({ foo: 1 })).toThrow();
    expect(() => migrateProject({ ...d, schemaVersion: 99 })).toThrow();
    // 保存形式1（範囲・反転の項目がない古いデータ）を読み込める
    const old = JSON.parse(JSON.stringify(d));
    old.schemaVersion = 1;
    old.figures = { f: { id: 'f', pageId: 'x', x: 0, y: 0 } };
    old.bubbles = { b: { id: 'b', pageId: 'x' } };
    const up = migrateProject(old);
    expect(up.schemaVersion).toBe(2);
    expect(up.figures.f.framing).toBe('full');
    expect(up.bubbles.b.flipX).toBe(false);
  });
});

describe('削除したポーズ', () => {
  it('パンチ・キック・構えは一覧になく、使っていた人物は角度を残してカスタム扱いになる', () => {
    expect(POSES.map((p) => p.id)).not.toContain('punch');
    expect(POSES.map((p) => p.id)).not.toContain('kick');
    expect(POSES.map((p) => p.id)).not.toContain('guard');
    const d = createProject('t');
    const pg = d.pageOrder[0];
    const doc = produce(d, (x) => {
      const id = addFigure(x, pg, { x: 300, y: 600 }, null);
      x.figures[id].pose = { preset: 'punch', joints: { ...x.figures[id].pose.joints, shoulderR: 90 } };
    });
    const out = migrateProject(JSON.parse(JSON.stringify(doc)));
    const f = Object.values(out.figures)[0];
    expect(f.pose.preset).toBe('stand');
    expect(f.pose.custom).toBe(true);
    expect(f.pose.joints.shoulderR).toBe(90);
  });
});
