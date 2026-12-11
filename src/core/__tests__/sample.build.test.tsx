// 見本（ガイド用）の作品データを作る：SAMPLE=1 のときだけ
// 出力：/home/claude/sample/sample-project.json（アプリで読み込めるバックアップ形式）と確認用SVG
import { mkdirSync, writeFileSync } from 'node:fs';
import { produce } from 'immer';
import { it } from 'vitest';
import { APP_VERSION } from '../constants';
import { figureGeometry, localToPage } from '../figureModel';
import { newId } from '../ids';
import { pageNotes, textNameTemplate } from '../notes';
import {
  addBubble, addCharacter, addFigure, addPart, autoAssign, changeAspect, composeFigure, createProject, setPose, setSpeaker, setView,
} from '../ops';
import { rectPoints } from '../geometry';
import type { BubbleShape, FigureView, PartKind, ProjectDoc, Rect, TailType, Vec } from '../types';
import { buildSvg } from '../../export/pngExport';

const OUT = '/home/claude/sample';

it.runIf(process.env.SAMPLE === '1')('build sample', () => {
  let doc = createProject('見本：スタバでドヤ顔');
  const pg = doc.pageOrder[0];

  doc = produce(doc, (d) => {
    changeAspect(d, pg, 'manuscript');
    const page = d.pages[pg];
    // ---- コマ割り（見本に合わせて手で置く） ----
    for (const id of page.panelIds) delete d.panels[id];
    page.panelIds = [];
    const panel = (r: Rect) => {
      const id = newId('pnl');
      d.panels[id] = { id, pageId: pg, points: rectPoints(r), memberIds: [], allowOverflow: false, locked: false, textName: '' };
      page.panelIds.push(id);
      return id;
    };
    const R1 = { y: 40, h: 420 }, R2 = { y: 478, h: 456 }, R3 = { y: 952, h: 422 };
    const pUR = panel({ x: 508, y: R1.y, w: 452, h: R1.h }); // 上段右
    const pUL = panel({ x: 40, y: R1.y, w: 454, h: R1.h }); // 上段左
    const pBooks = panel({ x: 532, y: R2.y, w: 428, h: 214 }); // 中段右上（スマホを置く）
    const pPhone = panel({ x: 754, y: R2.y + 228, w: 206, h: 228 }); // 中段右下・右（ポストする）
    const pMouth = panel({ x: 532, y: R2.y + 228, w: 208, h: 228 }); // 中段右下・左（口元）
    const pTab = panel({ x: 40, y: R2.y, w: 478, h: R2.h }); // 中段左の大ゴマ
    const pCafe = panel({ x: 40, y: R3.y, w: 920, h: R3.h }); // 下段

    const hime = addCharacter(d, '中指姫');
    const dao = addCharacter(d, 'DAOちゃん');
    const kei = addCharacter(d, 'けいすけ師匠');
    const look = (id: string, v: string) => (d.characters.find((c) => c.id === id)!.look = v);
    look(hime, '黒髪ロングのストレート、ぱっつん前髪、丸メガネ、黒いチョーカー、黒い服');
    look(dao, 'うさ耳、黒髪ロングで前髪の一部が白、白いポンポンのイヤリング、白いワンピース');
    look(kei, 'キツネ耳とふさふさのしっぽ、金髪ロング、白Tシャツとジーンズ');

    const box = (id: string) => {
      const ps = d.panels[id].points;
      const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    };
    const at = (id: string, fx: number, fy: number): Vec => {
      const b = box(id);
      return { x: b.x + b.w * fx, y: b.y + b.h * fy };
    };
    const fig = (pid: string, ch: string, pose: string, view: FigureView, comp: 'full' | 'upper' | 'face', fx: number, opts: { flip?: boolean; scale?: number; dy?: number } = {}) => {
      const id = addFigure(d, pg, at(pid, 0.5, 0.5), ch);
      setView(d, id, view);
      setPose(d, id, pose);
      d.figures[id].flipX = !!opts.flip; // 反転してから配置（見えている中心がずれないように）
      composeFigure(d, id, comp);
      const f = d.figures[id];
      if (opts.scale) {
        // 下端（切れ目）を保ったまま縮める
        const b = box(pid);
        const bottom = b.y + b.h;
        f.scale *= opts.scale;
        f.y = bottom - (bottom - f.y) * opts.scale;
      }
      const b = box(pid);
      f.x += b.x + b.w * fx - (b.x + b.w / 2);
      if (opts.dy) f.y += opts.dy;
      return id;
    };
    const head = (id: string) => {
      const f = d.figures[id];
      return localToPage(f, figureGeometry(f.view, f.pose.joints).head);
    };
    const bub = (pid: string, r: Rect, speaker: string | 'narration', shape: BubbleShape = 'ellipse', tail?: Vec, tailType: TailType = 'normal') => {
      const id = addBubble(d, pg, at(pid, 0.5, 0.5));
      const b = d.bubbles[id];
      Object.assign(b, { x: r.x, y: r.y, w: r.w, h: r.h, shape, tailType: tail ? tailType : 'none' });
      b.tail = tail ?? { x: r.x + r.w / 2, y: r.y + r.h };
      setSpeaker(d, id, speaker);
      autoAssign(d, id);
      return id;
    };
    const part = (pid: string, kind: PartKind, ch: string, fx: number, fy: number, scale: number, rotation = 0, flip = false) => {
      const id = addPart(d, pg, at(pid, fx, fy), kind, ch);
      Object.assign(d.parts[id], { scale, rotation, flipX: flip });
      autoAssign(d, id);
      return id;
    };
    /** 吹き出しの端から、頭の手前（頭の半径の1.5倍の位置）までしっぽを伸ばす（顔に重ねない） */
    const toward = (from: Vec, figId: string): Vec => {
      const h = head(figId);
      const r = 24 * d.figures[figId].scale * 1.5;
      const dx = from.x - h.x, dy = from.y - h.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: h.x + (dx / len) * r, y: h.y + (dy / len) * r };
    };

    // ■上段右：仕事終わり。2人が歩きながら話す
    const daoA = fig(pUR, dao, 'walk', 'back3q', 'upper', 0.3, { scale: 0.55 });
    const keiA = fig(pUR, kei, 'walk', 'side', 'upper', 0.7, { flip: true, scale: 0.58 });
    bub(pUR, { x: 890, y: 58, w: 52, h: 220 }, 'narration', 'rect');
    const bk = { x: 745, y: 58, w: 115, h: 150 };
    bub(pUR, bk, kei, 'ellipse', toward({ x: bk.x + bk.w * 0.5, y: bk.y + bk.h }, keiA));
    const bd = { x: 575, y: 75, w: 110, h: 140 };
    bub(pUR, bd, dao, 'ellipse', toward({ x: bd.x + bd.w * 0.5, y: bd.y + bd.h }, daoA));

    // ■上段左：雑踏。奥に2人の後ろ姿、手前に中指姫（スマホ）
    fig(pUL, dao, 'walk', 'back', 'upper', 0.14, { scale: 0.5 });
    fig(pUL, kei, 'walk', 'back', 'upper', 0.34, { scale: 0.56 });
    fig(pUL, hime, 'phone', 'front', 'upper', 0.74, { scale: 0.9 });

    // ■中段右上：本の上にスマホを置く手
    part(pBooks, 'hand-grab', hime, 0.62, 0.55, 1.5, -20, true);

    // ■中段右下・右：ポストするボタンをタップ
    part(pPhone, 'hand-point', hime, 0.45, 0.62, 1.25, -35);

    // ■中段右下・左：口元のアップ＋「……」
    part(pMouth, 'mouth', hime, 0.38, 0.42, 1.0);
    bub(pMouth, { x: 668, y: 726, w: 60, h: 180 }, hime, 'ellipse', { x: 650, y: 800 });

    // ■中段左：タブレットに向かう中指姫。心の声
    const himeT = fig(pTab, hime, 'sit-chair', 'front', 'upper', 0.62, { scale: 0.85 });
    const bt = { x: 60, y: 505, w: 110, h: 250 };
    bub(pTab, bt, hime, 'cloud', toward({ x: bt.x + bt.w, y: bt.y + bt.h * 0.8 }, himeT), 'bubbles');

    // ■下段：カフェ。DAOちゃん（左）とけいすけ師匠（右）
    const daoC = fig(pCafe, dao, 'think', 'front3q', 'upper', 0.36, { scale: 0.8 });
    const keiC = fig(pCafe, kei, 'think', 'front3q', 'upper', 0.62, { flip: true, scale: 0.8 });
    const bk2 = { x: 790, y: 975, w: 150, h: 290 };
    bub(pCafe, bk2, kei, 'ellipse', toward({ x: bk2.x, y: bk2.y + bk2.h * 0.6 }, keiC));
    const bd2 = { x: 60, y: 985, w: 100, h: 240 };
    bub(pCafe, bd2, dao, 'ellipse', toward({ x: bd2.x + bd2.w, y: bd2.y + bd2.h * 0.6 }, daoC));
  });

  mkdirSync(OUT, { recursive: true });
  const page = doc.pages[pg];
  writeFileSync(`${OUT}/sample-project.json`, JSON.stringify({ app: 'manga-name-tool', appVersion: APP_VERSION, exportedAt: new Date().toISOString(), project: doc as ProjectDoc }, null, 2));
  writeFileSync(`${OUT}/page.svg`, buildSvg(doc, page, { x: 0, y: 0, w: page.width, h: page.height }).svg);
  writeFileSync(`${OUT}/notes.txt`, pageNotes(doc, pg));
  writeFileSync(`${OUT}/template.txt`, textNameTemplate(doc, pg));
});
