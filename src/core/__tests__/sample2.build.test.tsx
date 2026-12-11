// 見本2（チュートリアル用）の作品データを作る：SAMPLE=2 のときだけ
// 『今日からマンガ家』1ページ・5コマ。A：DAOちゃん（教える側）／B：そうた（教わる側）
// 出力：/home/claude/sample2/ に、アプリで読み込めるバックアップ形式と確認用SVG
import { mkdirSync, writeFileSync } from 'node:fs';
import { produce } from 'immer';
import { it } from 'vitest';
import { APP_VERSION } from '../constants';
import { figureGeometry, localToPage } from '../figureModel';
import { newId } from '../ids';
import { pageNotes, textNameTemplate } from '../notes';
import { addBubble, addCharacter, addFigure, addPart, autoAssign, changeAspect, composeFigure, createProject, setPose, setSpeaker, setView } from '../ops';
import { rectPoints } from '../geometry';
import type { BubbleShape, FigureView, PartKind, ProjectDoc, Rect, Vec } from '../types';
import { buildSvg } from '../../export/pngExport';

const OUT = '/home/claude/sample2';

it.runIf(process.env.SAMPLE === '2')('build sample 2', () => {
  let doc = createProject('見本：今日からマンガ家');
  const pg = doc.pageOrder[0];

  doc = produce(doc, (d) => {
    changeAspect(d, pg, '9:16');
    const page = d.pages[pg];
    for (const id of page.panelIds) delete d.panels[id];
    page.panelIds = [];
    // 元の絵（943×1675）の座標をページの座標へ
    const sx = page.width / 943, sy = page.height / 1675;
    const panel = (x1: number, y1: number, x2: number, y2: number, textName: string) => {
      const id = newId('pnl');
      const r = { x: x1 * sx, y: y1 * sy, w: (x2 - x1) * sx, h: (y2 - y1) * sy };
      d.panels[id] = { id, pageId: pg, points: rectPoints(r), memberIds: [], allowOverflow: false, locked: false, textName };
      page.panelIds.push(id);
      return id;
    };
    const p1 = panel(16, 20, 924, 433,
      '部屋。Bはパソコンの前のいすに座り、右をふり向いてきょとん。Aは立って、頭の後ろに手をやってにこにこ。\nA「そうたくん、マンガ描いてみたいって言ってたよね？」\nA「わたし、いいもの見つけたんだ」');
    const p2 = panel(424, 453, 924, 805, 'バストアップ。Aがスマホの画面を見せ、Bがのぞきこむ。\nA「これこれ」');
    const p3 = panel(16, 453, 410, 805, 'Aの手とスマホのアップ。画面は白いまま。\nA「コマを割って、人形を置くだけ。絵はAIが描いてくれるの」');
    const p4 = panel(16, 824, 924, 1312,
      'Bの想像のシーン（コマのふちはもくもくの想像の形）。ベレー帽をかぶり、ペンを持ってドヤ顔のB。まわりに原稿の山とキラキラ。セリフなし。');
    const p5 = panel(16, 1330, 924, 1658,
      '我にかえったBが、自分を指さしてあせって驚く（汗）。Aはにっこりして、Bを指さす。\nB「えっ…ボクにも描けるの！？」\nA「今日から、そうたくんもマンガ家だよ」');

    const dao = addCharacter(d, 'DAOちゃん');
    const sota = addCharacter(d, 'そうた');
    d.characters.find((c) => c.id === dao)!.look = 'うさ耳、黒髪ロングで前髪の一部が白、白いポンポンのイヤリング';
    d.characters.find((c) => c.id === sota)!.look = '明るい金髪のくせっ毛、丸メガネ、オリーブ色のジャケットにクリーム色のパーカー、茶色のチェックのパンツ';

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
      d.figures[id].flipX = !!opts.flip;
      composeFigure(d, id, comp);
      const f = d.figures[id];
      const b = box(pid);
      if (opts.scale) {
        const bottom = b.y + b.h;
        f.scale *= opts.scale;
        f.y = bottom - (bottom - f.y) * opts.scale;
      }
      f.x += b.x + b.w * fx - (b.x + b.w / 2);
      if (opts.dy) f.y += opts.dy;
      return id;
    };
    const head = (id: string) => {
      const f = d.figures[id];
      return localToPage(f, figureGeometry(f.view, f.pose.joints).head);
    };
    const toward = (from: Vec, figId: string): Vec => {
      const h = head(figId);
      const r = 24 * d.figures[figId].scale * 1.5;
      const dx = from.x - h.x, dy = from.y - h.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: h.x + (dx / len) * r, y: h.y + (dy / len) * r };
    };
    const bub = (pid: string, r: Rect, speaker: string, tail?: Vec, shape: BubbleShape = 'ellipse') => {
      const id = addBubble(d, pg, at(pid, 0.5, 0.5));
      const b = d.bubbles[id];
      Object.assign(b, { x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy, shape, tailType: tail ? 'normal' : 'none' });
      b.tail = tail ?? { x: b.x + b.w / 2, y: b.y + b.h };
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
    const fromImg = (x: number, y: number): Vec => ({ x: x * sx, y: y * sy });

    // ■1コマ目：Bは座ってふり向く（左）、Aは立って頭をかく（右）
    fig(p1, sota, 'sit-chair', 'front3q', 'upper', 0.22, { scale: 0.8 });
    const a1 = fig(p1, dao, 'scratch-head', 'front3q', 'full', 0.8, { flip: true, scale: 1.08, dy: 18 });
    bub(p1, { x: 430, y: 35, w: 170, h: 130 }, dao, toward(fromImg(590, 140), a1)); // 右：先に読む
    bub(p1, { x: 250, y: 35, w: 175, h: 130 }, dao); // 左：続き（しっぽなし）

    // ■2コマ目（2段目の右）：Bがのぞきこみ（左）、Aがスマホを見せる（右）
    fig(p2, sota, 'peek', 'side', 'upper', 0.32, { scale: 0.85 });
    const a2 = fig(p2, dao, 'show-phone', 'side', 'upper', 0.74, { flip: true, scale: 0.8, dy: 30 });
    bub(p2, { x: 690, y: 462, w: 112, h: 82 }, dao, toward(fromImg(780, 540), a2));

    // ■3コマ目（2段目の左）：スマホを持つAの手のアップ
    part(p3, 'hand-grab', dao, 0.4, 0.6, 2.4, 0);
    bub(p3, { x: 285, y: 462, w: 120, h: 125 }, dao, fromImg(330, 600));

    // ■4コマ目：Bの想像。ドヤ顔で胸をはる
    fig(p4, sota, 'hands-hips', 'front', 'upper', 0.5, { scale: 0.95 });

    // ■5コマ目：Bは自分を指さして驚く（左）、AはBを指さす（右）
    const b5 = fig(p5, sota, 'point-self', 'front3q', 'upper', 0.3, { scale: 0.8 });
    const a5 = fig(p5, dao, 'point', 'side', 'upper', 0.62, { flip: true, scale: 0.8 });
    bub(p5, { x: 28, y: 1342, w: 118, h: 88 }, sota, toward(fromImg(130, 1425), b5));
    bub(p5, { x: 750, y: 1342, w: 162, h: 96 }, dao, toward(fromImg(770, 1432), a5));
  });

  mkdirSync(OUT, { recursive: true });
  const page = doc.pages[pg];
  writeFileSync(`${OUT}/sample-project.json`, JSON.stringify({ app: 'manga-name-tool', appVersion: APP_VERSION, exportedAt: new Date().toISOString(), project: doc as ProjectDoc }, null, 2));
  writeFileSync(`${OUT}/page.svg`, buildSvg(doc, page, { x: 0, y: 0, w: page.width, h: page.height }).svg);
  writeFileSync(`${OUT}/notes.txt`, pageNotes(doc, pg));
  writeFileSync(`${OUT}/template.txt`, textNameTemplate(doc, pg));
});
