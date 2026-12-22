// ============================================================
// ネームの点検（2026-12-22〜）：コマ割りの決まりのうち、コマ・人物・吹き出しの位置から計算だけで気づけるもの。
// AI は使わない。わざとの演出もあるので、要修正は明らかなもの（顔に重なる・しっぽが刺さる）だけにする。
// ============================================================
import { bbox, polygonArea } from './geometry';
import { cropOf, figJoints, figureGeometry, figureVisibleCenter, localToPage, visibleBounds } from './figureModel';
import { panelLabels, readingOrder } from './labels';
import { isSfx } from './ops';
import { partCorners } from './partModel';
import type { Bubble, Figure, Page, Panel, ProjectDoc, Rect, Vec } from './types';

export type Severity = '要修正' | '注意' | '確認';
export const SEVERITIES: Severity[] = ['要修正', '注意', '確認'];

/** 読み方：SNSで1枚ずつ／本の見開き（1ページ目が右ページ）／本の見開き（1ページ目が左ページ） */
export type ReadingMode = 'sns' | 'book-right' | 'book-left';
export const READING_MODES: { id: ReadingMode; name: string }[] = [
  { id: 'sns', name: 'SNSで1枚ずつ' },
  { id: 'book-right', name: '本の見開き（1ページ目が右）' },
  { id: 'book-left', name: '本の見開き（1ページ目が左）' },
];

export interface Finding {
  /** 「わざと」にしたときの印（同じ所の同じ気づき） */
  key: string;
  severity: Severity;
  pageId: string;
  panelIds: string[];
  /** どこか（例：P2 右上コマ） */
  where: string;
  text: string;
}

export function readingOf(doc: ProjectDoc): ReadingMode {
  return doc.reading ?? 'sns';
}

/** 見開きの組（右ページ・左ページ）。SNSのときは空 */
export function spreads(doc: ProjectDoc, mode = readingOf(doc)): { right: string | null; left: string | null }[] {
  if (mode === 'sns') return [];
  const ids = [...doc.pageOrder];
  const out: { right: string | null; left: string | null }[] = [];
  if (mode === 'book-left') out.push({ right: null, left: ids.shift() ?? null });
  for (let i = 0; i < ids.length; i += 2) out.push({ right: ids[i], left: ids[i + 1] ?? null });
  return out;
}

// ---------- 形の計算 ----------
const area = (p: Panel) => Math.abs(polygonArea(p.points));
const near = (a: number, b: number, k: number) => Math.abs(a - b) <= Math.max(a, b) * k;

interface Circle { c: Vec; r: number }

/** 見えている頭（顔）の丸。下半身だけなど、頭が切れていれば null */
export function headCircle(f: Figure): Circle | null {
  const j = figJoints(f);
  const g = figureGeometry(f.view, j);
  const vb = visibleBounds(f.view, j, cropOf(f));
  if (g.head.y < vb.y - g.headR * 0.5 || g.head.y > vb.y + vb.h + g.headR * 0.5) return null;
  return { c: localToPage(f, g.head), r: g.headR * f.scale };
}

function inBubble(b: Bubble, p: Vec, shrink = 1): boolean {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const rx = (b.w / 2) * shrink, ry = (b.h / 2) * shrink;
  if (b.shape === 'rect') return Math.abs(p.x - cx) <= rx && Math.abs(p.y - cy) <= ry;
  return ((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2 <= 1;
}

/** 丸の中の点（ならべた見本の点）のうち、吹き出しに入る割合 */
function coverCircle(b: Bubble, c: Circle): number {
  let n = 0, hit = 0;
  for (let i = -2; i <= 2; i++)
    for (let k = -2; k <= 2; k++) {
      const p = { x: c.c.x + (i / 2.5) * c.r, y: c.c.y + (k / 2.5) * c.r };
      if ((p.x - c.c.x) ** 2 + (p.y - c.c.y) ** 2 > c.r * c.r) continue;
      n++;
      if (inBubble(b, p)) hit++;
    }
  return n ? hit / n : 0;
}

function coverRect(b: Bubble, r: Rect): number {
  let n = 0, hit = 0;
  for (let i = 0; i <= 4; i++)
    for (let k = 0; k <= 4; k++) {
      n++;
      if (inBubble(b, { x: r.x + (r.w * i) / 4, y: r.y + (r.h * k) / 4 })) hit++;
    }
  return hit / n;
}

/** 吹き出しの読む順：上にあるものが先、高さが重なっていれば右が先 */
function readsBefore(a: Bubble, b: Bubble): boolean {
  if (a.y + a.h <= b.y + 2) return true;
  if (b.y + b.h <= a.y + 2) return false;
  return a.x + a.w / 2 > b.x + b.w / 2;
}

export function bubblesInReadingOrder(doc: ProjectDoc, panelId: string): Bubble[] {
  const list = doc.panels[panelId].memberIds.map((id) => doc.bubbles[id]).filter((b): b is Bubble => !!b);
  return list.sort((a, b) => (readsBefore(a, b) ? -1 : readsBefore(b, a) ? 1 : 0));
}

const figsOf = (doc: ProjectDoc, p: Panel) => p.memberIds.map((id) => doc.figures[id]).filter((f): f is Figure => !!f);
const bubsOf = (doc: ProjectDoc, p: Panel) => p.memberIds.map((id) => doc.bubbles[id]).filter((b): b is Bubble => !!b);
const partsOf = (doc: ProjectDoc, p: Panel) => p.memberIds.map((id) => doc.parts[id]).filter((x) => !!x);

const FACE_PARTS = new Set(['face-front', 'face-front3q', 'face-side', 'face-back3q', 'face-back', 'eyes', 'mouth', 'icon-face']);

/** コマの近さ：寄り（顔・バストアップ）か */
function isClose(doc: ProjectDoc, p: Panel): boolean {
  const figs = figsOf(doc, p);
  const faces = partsOf(doc, p).filter((x) => FACE_PARTS.has(x.kind));
  if (figs.some((f) => f.framing === 'full' || f.framing === 'upper' || f.framing === 'lower' || f.shot === 'long')) return false;
  return figs.some((f) => f.framing === 'bust') || (faces.length > 0 && figs.length === 0);
}

/** 正面・コマのまん中・まっすぐ立つ人物がいるか */
function isStiff(doc: ProjectDoc, p: Panel): boolean {
  const box = bbox(p.points);
  return figsOf(doc, p).some((f) => {
    if (f.view !== 'front' || f.pose.preset !== 'stand' || f.pose.custom) return false;
    const c = figureVisibleCenter(f);
    return Math.abs(c.x - (box.x + box.w / 2)) < box.w * 0.12;
  });
}

/** 段の境目（その高さを横切るコマがない線） */
function tierLines(panels: Panel[]): number[] {
  const boxes = panels.map((p) => bbox(p.points));
  const ys = boxes.map((b) => b.y + b.h);
  return ys.filter((y) => boxes.some((b) => b.y > y) && !boxes.some((b) => b.y < y - 6 && b.y + b.h > y + 6));
}

// ---------- 点検 ----------
export function inspect(doc: ProjectDoc): Finding[] {
  const out: Finding[] = [];
  const pageNo = new Map(doc.pageOrder.map((id, i) => [id, i + 1]));
  const labelOf = new Map<string, string>();
  const ordered: Panel[] = [];
  for (const pid of doc.pageOrder) {
    const page = doc.pages[pid];
    if (!page) continue;
    const panels = page.panelIds.map((id) => doc.panels[id]).filter(Boolean);
    for (const [id, l] of panelLabels(panels)) labelOf.set(id, `P${pageNo.get(pid)} ${l}`);
    for (const id of readingOrder(panels)) ordered.push(doc.panels[id]);
  }
  const whereOf = (ids: string[]) => {
    const ls = ids.map((id) => labelOf.get(id) ?? 'コマ');
    return ls.length <= 2 ? ls.join('・') : `${ls[0]} から ${ls.length}コマ`;
  };
  const add = (kind: string, severity: Severity, panelIds: string[], text: string, pageId?: string) =>
    out.push({ key: `${kind}:${panelIds.join(',')}`, severity, pageId: pageId ?? doc.panels[panelIds[0]].pageId, panelIds, where: whereOf(panelIds), text });

  // 続いているもの（作品の読む順で）
  const runs = (test: (a: Panel, b: Panel) => boolean, min: number, cb: (ids: string[]) => void) => {
    let run: Panel[] = [];
    const flush = () => run.length >= min && cb(run.map((p) => p.id));
    for (const p of ordered) {
      if (run.length && test(run[run.length - 1], p)) run.push(p);
      else {
        flush();
        run = [p];
      }
    }
    flush();
  };
  const filled = (p: Panel) => p.memberIds.length > 0;
  const sameShape = (a: Panel, b: Panel) => {
    const x = bbox(a.points), y = bbox(b.points);
    return filled(a) && filled(b) && near(area(a), area(b), 0.1) && near(x.w, y.w, 0.1) && near(x.h, y.h, 0.1);
  };
  runs(sameShape, 3, (ids) => add('same-size', '確認', ids, `同じ形と大きさのコマが${ids.length}つ続いています。反復のリズムや小さな変化を読ませたいならそのままで大丈夫です。そうでなければ、大小をつけると見せ場がはっきりします。`));
  runs((a, b) => isClose(doc, a) && isClose(doc, b), 4, (ids) => add('same-shot', '確認', ids, `顔やバストアップの寄りが${ids.length}コマ続いています。二人の位置関係や手の動き、相手が見ているものを見せた方が伝わるコマがないか見てみてください。`));
  runs((a, b) => isStiff(doc, a) && isStiff(doc, b), 3, (ids) => add('stiff', '確認', ids, `正面・コマのまん中・まっすぐ立つ人物が${ids.length}コマ続いています。止まっていること自体に意味がある場面でなければ、向きや位置を少し変えると動きが出ます。`));

  for (const pid of doc.pageOrder) {
    const page = doc.pages[pid];
    if (!page) continue;
    const panels = page.panelIds.map((id) => doc.panels[id]).filter(Boolean);
    const order = readingOrder(panels).map((id) => doc.panels[id]);
    const boxes = new Map(panels.map((p) => [p.id, bbox(p.points)]));
    const minX = Math.min(...[...boxes.values()].map((b) => b.x));
    const maxX = Math.max(...[...boxes.values()].map((b) => b.x + b.w));

    // 全幅の横長コマが3段以上続く
    const wide = (p: Panel) => p.memberIds.length > 0 && boxes.get(p.id)!.w >= (maxX - minX) * 0.92 && boxes.get(p.id)!.w > boxes.get(p.id)!.h;
    let wr: string[] = [];
    const flushWide = () => wr.length >= 3 && add('wide-tiers', '確認', wr, `ページの幅いっぱいの横長コマが${wr.length}段続いています。同じ段の中で大小をつけた方が、動きや会話のつながりが見せやすくならないか見てみてください。`);
    for (const p of order) {
      if (wide(p)) wr.push(p.id);
      else {
        flushWide();
        wr = [];
      }
    }
    flushWide();

    // 枠なしのコマが2つ以上
    const frameless = panels.filter((p) => p.frame === 'none').map((p) => p.id);
    if (frameless.length >= 2) add('frameless', '確認', frameless, `枠なしのコマが${frameless.length}つあります。枠を外す表現は、時間が飛ぶ所や決定的な沈黙に絞ると効きます。`);

    // 段の間と同じ段のコマの間・斜めの枠の間隔
    let rowGapMax = 0, tierGapMin = Infinity;
    const rowGapIds: string[] = [];
    for (const a of panels)
      for (const b of panels) {
        if (a === b) continue;
        const A = boxes.get(a.id)!, B = boxes.get(b.id)!;
        const vOver = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
        const hOver = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
        // A が左、B が右で横に並ぶ
        if (vOver > Math.min(A.h, B.h) * 0.5 && B.x >= A.x + A.w - 1) {
          const gap = B.x - (A.x + A.w);
          if (gap < 80 && gap > rowGapMax) {
            rowGapMax = gap;
            rowGapIds[0] = a.id;
            rowGapIds[1] = b.id;
          }
          if (gap < 80 && vOver > Math.min(A.h, B.h) * 0.8) {
            const top = b.points[0].x - a.points[1].x, bottom = b.points[3].x - a.points[2].x;
            const slanted = Math.abs(a.points[1].x - a.points[2].x) > 3 || Math.abs(b.points[0].x - b.points[3].x) > 3;
            if (slanted && Math.abs(top - bottom) > 8) add('slant-gap', '注意', [b.id, a.id], '斜めの枠の向かい合う線の間隔が、上と下でちがいます。間隔をそろえると、傾きの狙いが伝わりやすくなります。');
          }
        }
        // A が上、B が下
        if (hOver > Math.min(A.w, B.w) * 0.5 && B.y >= A.y + A.h - 1) {
          const gap = B.y - (A.y + A.h);
          if (gap < 80) tierGapMin = Math.min(tierGapMin, gap);
          if (gap < 80 && hOver > Math.min(A.w, B.w) * 0.8) {
            const right = b.points[1].y - a.points[2].y, left = b.points[0].y - a.points[3].y;
            const slanted = Math.abs(a.points[3].y - a.points[2].y) > 3 || Math.abs(b.points[0].y - b.points[1].y) > 3;
            if (slanted && Math.abs(right - left) > 8) add('slant-gap', '注意', [a.id, b.id], '斜めの枠の向かい合う線の間隔が、右と左でちがいます。間隔をそろえると、傾きの狙いが伝わりやすくなります。');
          }
        }
      }
    if (rowGapIds.length === 2 && tierGapMin < Infinity && tierGapMin + 2 < rowGapMax)
      add('tier-gap', '注意', [...rowGapIds], '段と段の間が、同じ段のコマどうしの間より狭くなっています。段の間を広くすると、次に横へ進むか下へ進むかが伝わりやすくなります。', pid);

    for (const p of order) {
      const figs = figsOf(doc, p);
      const bubs = bubsOf(doc, p);
      const talk = bubs.filter((b) => !isSfx(b));
      // 吹き出しがコマの半分以上
      const cover = talk.reduce((s, b) => s + b.w * b.h * (b.shape === 'rect' ? 1 : 0.785), 0);
      if (talk.length && cover > area(p) * 0.5) add('bubble-cover', '注意', [p.id], '吹き出しがコマの半分以上を占めています。セリフを減らすか、コマを分けると、絵の見せたい所に目が止まります。');

      // 吹き出しが顔に重なる
      const faces: { name: string; hit: (b: Bubble) => number }[] = [
        ...figs.map((f) => ({ f, c: headCircle(f) })).filter((x) => x.c).map(({ f, c }) => ({ name: doc.characters.find((ch) => ch.id === f.characterId)?.label ?? '人物', hit: (b: Bubble) => coverCircle(b, c!) })),
        ...partsOf(doc, p).filter((x) => FACE_PARTS.has(x.kind)).map((x) => ({ name: x.kind === 'mouth' ? '口元' : x.kind === 'eyes' ? '目元' : '顔', hit: (b: Bubble) => coverRect(b, bbox(partCorners(x))) })),
      ];
      const hidden = new Set<string>();
      for (const b of talk) for (const fc of faces) if (fc.hit(b) >= 0.35) hidden.add(fc.name);
      if (hidden.size) add('face-hidden', '要修正', [p.id], `吹き出しが${[...hidden].join('・')}の顔に重なっています。目・口・頭の輪郭を隠さない位置へ動かしてください。`);

      // しっぽ：別の吹き出しに刺さる／話者以外を指す
      for (const b of talk) {
        if (b.tailType === 'none' || b.offscreen) continue;
        const into = talk.find((o) => o !== b && o.id !== b.linkTo && o.linkTo !== b.id && inBubble(o, b.tail, 0.9));
        if (into) {
          add('tail-into', '要修正', [p.id], 'しっぽの先が、別の吹き出しに刺さっています。だれの声かわかるよう、しっぽを話す人の方へ向けてください。');
          break;
        }
      }
      for (const b of talk) {
        if (b.tailType === 'none' || b.offscreen || b.narration || !b.speakerId) continue;
        const heads = figs.filter((f) => f.characterId).map((f) => ({ f, c: headCircle(f)?.c ?? figureVisibleCenter(f) }));
        const own = heads.filter((h) => h.f.characterId === b.speakerId);
        if (!own.length || heads.length < 2) continue;
        const d = (v: Vec) => Math.hypot(v.x - b.tail.x, v.y - b.tail.y);
        const nearest = heads.reduce((m, h) => (d(h.c) < d(m.c) ? h : m));
        if (nearest.f.characterId !== b.speakerId && Math.min(...own.map((h) => d(h.c))) > d(nearest.c) * 1.3) {
          const who = doc.characters.find((c) => c.id === b.speakerId)?.label ?? '話す人';
          add('tail-speaker', '注意', [p.id], `${who}の吹き出しのしっぽが、ほかの人物の方を向いています。しっぽの先を${who}に近づけてください。`);
          break;
        }
      }

      // テキストネームの順と、吹き出しの位置から読める順
      const tn = p.textName ?? '';
      const known = talk.map((b) => ({ b, at: (b.dialogue ?? '').trim().length >= 2 ? tn.indexOf((b.dialogue ?? '').trim().slice(0, 8)) : -1 })).filter((x) => x.at >= 0);
      if (known.some((x, i) => known.some((y, k) => k !== i && x.at < y.at && readsBefore(y.b, x.b))))
        add('bubble-order', '注意', [p.id], 'テキストネームのセリフの順と、吹き出しの位置から読める順（右から左、上から下）がちがいます。先に読む吹き出しを右か上に置くか、コマを分けてください。');

      // 会話しているのに、見ている相手が決まっていない人物
      const named = figs.filter((f) => f.characterId);
      if (named.length >= 2 && talk.some((b) => b.speakerId) && named.some((f) => !f.lookAt)) add('gaze', '確認', [p.id], '会話のコマで、だれを見ているかが決まっていない人物がいます。視線の先（相手・物・読者）を決めると、作画で向きがぶれにくくなります。');
    }

    // 会話している2人の左右が入れ替わる（同じページの続くコマ）
    for (let i = 1; i < order.length; i++) {
      const a = figsOf(doc, order[i - 1]).filter((f) => f.characterId), b = figsOf(doc, order[i]).filter((f) => f.characterId);
      const ids = [...new Set(a.map((f) => f.characterId!))].filter((id) => b.some((f) => f.characterId === id));
      if (ids.length < 2) continue;
      const x = (list: Figure[], id: string) => figureVisibleCenter(list.find((f) => f.characterId === id)!).x;
      const [c1, c2] = ids;
      if (Math.sign(x(a, c1) - x(a, c2)) !== Math.sign(x(b, c1) - x(b, c2))) {
        const n = (id: string) => doc.characters.find((c) => c.id === id)?.label ?? '人物';
        add('swap-lr', '注意', [order[i - 1].id, order[i].id], `${n(c1)}と${n(c2)}の左右が、続くコマで入れ替わっています。わざとカメラを反対側へ移すなら、位置がわかる絵をはさむと迷いません。`);
      }
    }
  }

  // 見開き（本のとき）
  for (const s of spreads(doc)) {
    const R = s.right ? doc.pages[s.right] : null, L = s.left ? doc.pages[s.left] : null;
    const pageGutter = (page: Page, side: 'left' | 'right') => {
      const zone = page.width * 0.06;
      const inZone = (x0: number, x1: number) => (side === 'left' ? x0 < zone : x1 > page.width - zone);
      const panels = page.panelIds.map((id) => doc.panels[id]).filter(Boolean);
      for (const p of panels) {
        const hits: string[] = [];
        for (const f of figsOf(doc, p)) {
          const c = headCircle(f);
          if (c && inZone(c.c.x - c.r, c.c.x + c.r)) hits.push('顔');
        }
        for (const b of bubsOf(doc, p)) if (!isSfx(b) && inZone(b.x, b.x + b.w)) hits.push('吹き出し');
        if (hits.length) add('gutter', '注意', [p.id], `見開きの綴じ目の近くに${[...new Set(hits)].join('・')}があります。綴じ目には目・口・文字・大事な小道具を置かないようにしてください。`);
      }
    };
    if (R) pageGutter(R, 'left');
    if (L) pageGutter(L, 'right');
    if (R && L) {
      const lr = tierLines(R.panelIds.map((id) => doc.panels[id]).filter(Boolean));
      const ll = tierLines(L.panelIds.map((id) => doc.panels[id]).filter(Boolean));
      if (lr.some((y) => ll.some((z) => Math.abs(y - z) < 12))) {
        const first = (pg: Page) => readingOrder(pg.panelIds.map((id) => doc.panels[id]).filter(Boolean))[0];
        add('tier-align', '確認', [first(R), first(L)].filter(Boolean), '見開きの左右で、段の境目の高さがそろっています。隣のページまで一続きの段に見えないよう、少しずらすと読む順が迷いません。', R.id);
      }
    }
  }

  const sev = (s: Severity) => SEVERITIES.indexOf(s);
  return out.sort((a, b) => (pageNo.get(a.pageId) ?? 0) - (pageNo.get(b.pageId) ?? 0) || sev(a.severity) - sev(b.severity));
}

/** 「わざと」にしたものを除く */
export function activeFindings(doc: ProjectDoc): Finding[] {
  const skip = new Set(doc.inspectSkip ?? []);
  return inspect(doc).filter((f) => !skip.has(f.key));
}
