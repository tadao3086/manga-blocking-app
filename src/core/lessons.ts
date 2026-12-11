// ============================================================
// 基礎チュートリアル（コース）の中身と判定。画面に依存しない。
// 判定は「この手順を始めたときの作品（base）」と「今の作品（doc）」の違い、
// または画面から届いた合図（signals：ズーム・長押し・取り消し・選択など）で行う。
// ============================================================
import { addBubble, addCharacter, addFigure, applyTemplate, autoAssign, changeAspect, createProject } from './ops';
import { bbox } from './geometry';
import { createTutorialProject, tutorialPanels } from './tutorial';
import type { Bubble, Figure, PartCloseup, ProjectDoc } from './types';

export interface LessonCtx {
  doc: ProjectDoc;
  /** この手順を始めたときの作品 */
  base: ProjectDoc;
  /** この手順を始めてから届いた合図 */
  signals: ReadonlySet<string>;
}

export type LessonGo = { kind: 'template' } | { kind: 'panel'; index: number } | { kind: 'page' } | { kind: 'export' } | { kind: 'project' };

/** 光らせる場所（画面の data-tour）。上から順に、見えているものを1つ使う */
export interface LessonTarget {
  id: string;
  /** その場所を光らせているときの、ひとこと */
  hint: string;
}

export interface LessonCheck {
  label: string;
  done: (c: LessonCtx) => boolean;
  targets?: LessonTarget[];
  hint?: string;
  gesture?: LessonGesture;
}

export type LessonGesture = 'tap' | 'drag' | 'pinch' | 'longpress';

export interface LessonStep {
  title: string;
  /** 旧形式（帯で読ませる）のやること。コーチマーク形式では使わない */
  todo?: string[];
  /** コーチマーク形式：光らせる所が見つからないときのひとこと */
  hint?: string;
  targets?: LessonTarget[];
  /** 指の動きのアニメ（光らせた所、なければ画面のまん中で） */
  gesture?: LessonGesture;
  /** できたときのほめ言葉（1秒だけ出る） */
  praise?: string;
  /** チェックリスト（自動で✓）。あれば、まだの項目のうち最初のものを光らせる */
  checks?: LessonCheck[];
  textName?: string;
  go?: LessonGo;
  goLabel?: string;
  done: (c: LessonCtx) => boolean;
}

export type CourseId = 'common' | 'figure' | 'part' | 'bubble' | 'panel' | 'page' | 'sample';

export interface Course {
  id: CourseId;
  name: string;
  summary: string;
  minutes: number;
  steps: LessonStep[];
  /** 練習用の作品を作る（まだ作っていないコースは undefined＝準備中） */
  create?: () => ProjectDoc;
  /** お手本の画像（あれば） */
  sampleImage?: string;
  /** 光らせて案内する新しい形式（1.9.0〜）。false は帯で読ませる旧形式 */
  coach?: boolean;
  /** 始める画面（なし＝編集画面、'project'＝ページ一覧） */
  start?: 'project';
}

// ---------- 判定の部品 ----------
const figs = (d: ProjectDoc) => Object.values(d.figures);
const count = (d: ProjectDoc) => Object.keys(d.figures).length + Object.keys(d.bubbles).length + Object.keys(d.parts).length;
/** 手順を始めたときにもいた人物のうち、条件に合うものがある */
const someFigChanged = (c: LessonCtx, fn: (now: Figure, before: Figure) => boolean) =>
  figs(c.doc).some((f) => {
    const b = c.base.figures[f.id];
    return !!b && fn(f, b);
  });
/** 新しく置いた人物も含めて、条件に合うものがある（新しい人物は before なし） */
const anyFig = (c: LessonCtx, fn: (now: Figure, before: Figure | undefined) => boolean) => figs(c.doc).some((f) => fn(f, c.base.figures[f.id]));

/** 手順を始めたときにもあったパーツ・吹き出しのうち、条件に合うものがある */
const somePartChanged = (c: LessonCtx, fn: (now: PartCloseup, before: PartCloseup) => boolean) =>
  Object.values(c.doc.parts).some((p) => {
    const b = c.base.parts[p.id];
    return !!b && fn(p, b);
  });
const someBubbleChanged = (c: LessonCtx, fn: (now: Bubble, before: Bubble) => boolean) =>
  Object.values(c.doc.bubbles).some((p) => {
    const b = c.base.bubbles[p.id];
    return !!b && fn(p, b);
  });

/** 練習用の作品の土台：キャラ2人（A：DAOちゃん／B：そうた）を登録 */
function practice(name: string, templateId: string): ProjectDoc {
  const doc = createProject(name);
  applyTemplate(doc, doc.pageOrder[0], templateId);
  addCharacter(doc, 'DAOちゃん');
  addCharacter(doc, 'そうた');
  return doc;
}
const centerOf = (doc: ProjectDoc, panelId: string) => {
  const b = bbox(doc.panels[panelId].points);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
};

// ---------- 共通の操作 ----------
const COMMON: Course = {
  id: 'common',
  name: '共通の操作',
  summary: 'ズーム・選ぶ・重なり順・消す・取り消す',
  minutes: 3,
  create: () => {
    const doc = practice('練習：共通の操作', 't2-v');
    const pg = doc.pageOrder[0];
    const [p1, p2] = doc.pages[pg].panelIds;
    const c = centerOf(doc, p1);
    addFigure(doc, pg, { x: c.x - 40, y: c.y }, doc.characters[0].id);
    addFigure(doc, pg, { x: c.x + 40, y: c.y + 10 }, doc.characters[1].id);
    const b = addBubble(doc, pg, centerOf(doc, p2));
    autoAssign(doc, b);
    return doc;
  },
  coach: true,
  steps: [
    {
      title: '画面を大きくしよう',
      hint: '2本の指で広げてみて（Macは Ctrl＋スクロール）',
      targets: [{ id: 'canvas', hint: '2本の指で広げてみて（Macは Ctrl＋スクロール）' }],
      gesture: 'pinch',
      praise: '大きくなった！もどすときは、つまむだけ',
      done: (c) => c.signals.has('zoom'),
    },
    {
      title: 'タップで選ぼう',
      targets: [{ id: 'figure', hint: '人物をタップ' }],
      gesture: 'tap',
      praise: '選べた！下のボタンが人物用に変わったよ',
      done: (c) => c.signals.has('select'),
    },
    {
      title: '重なりから選ぼう',
      targets: [{ id: 'figure', hint: '2人が重なっている所を長押し' }],
      gesture: 'longpress',
      praise: '長押しすると、うしろの素材も選べるよ',
      done: (c) => c.signals.has('longpress'),
    },
    {
      title: '手前に出そう',
      hint: 'うしろの人物を選んでから「その他」',
      targets: [
        { id: 'press-figure', hint: 'うしろにいる人物をタップ' },
        { id: 'layer-front', hint: '「最前面」をタップ' },
        { id: 'tool-more', hint: '「その他」をタップ' },
        { id: 'figure', hint: 'うしろの人物をタップ' },
      ],
      gesture: 'tap',
      praise: '手前に出てきた！',
      done: (c) => {
        const pg = c.doc.pageOrder[0];
        const now = c.doc.pages[pg]?.layerOrder.join(',');
        const before = c.base.pages[pg]?.layerOrder.join(',');
        return !!now && !!before && now !== before && Object.keys(c.doc.figures).length >= Object.keys(c.base.figures).length;
      },
    },
    {
      title: '消してみよう',
      targets: [
        { id: 'trash-bubble', hint: 'ゴミ箱をタップ' },
        { id: 'bubble', hint: '吹き出しをタップ' },
      ],
      gesture: 'tap',
      praise: '消せた！',
      done: (c) => count(c.doc) < count(c.base),
    },
    {
      title: '元に戻そう',
      targets: [{ id: 'undo', hint: '↶ をタップ' }],
      gesture: 'tap',
      praise: 'まちがえても、↶ で戻せるよ',
      done: (c) => c.signals.has('undo'),
    },
  ],
};

// ---------- 人物 ----------
const FIGURE: Course = {
  id: 'figure',
  name: '人物',
  summary: '置く・動かす・大きさ・ポーズ・関節・向き・範囲・キャラ',
  minutes: 5,
  create: () => practice('練習：人物', 't1'),
  coach: true,
  steps: [
    {
      title: '人物を置こう',
      targets: [
        { id: 'char-A', hint: 'A（DAOちゃん）をタップ' },
        { id: 'add-figure', hint: '「人物」をタップ' },
      ],
      gesture: 'tap',
      praise: '置けた！',
      done: (c) => Object.keys(c.doc.figures).length > Object.keys(c.base.figures).length,
    },
    {
      title: '指で動かそう',
      targets: [{ id: 'figure', hint: '人物を指で引っぱる' }],
      gesture: 'drag',
      praise: '動かせた！',
      done: (c) => someFigChanged(c, (f, b) => Math.abs(f.x - b.x) + Math.abs(f.y - b.y) > 4),
    },
    {
      title: '大きさを変えよう',
      targets: [
        { id: 'handle-scale', hint: '角の■を引っぱる' },
        { id: 'figure', hint: 'まず人物をタップ' },
      ],
      gesture: 'drag',
      praise: '頭の上の丸いつまみで、かたむけることもできるよ',
      done: (c) => someFigChanged(c, (f, b) => Math.abs(f.scale - b.scale) > 0.01 || Math.abs(f.rotation - b.rotation) > 1),
    },
    {
      title: 'ポーズを変えよう',
      hint: '好きなポーズをタップ',
      targets: [
        { id: 'tool-pose', hint: '「ポーズ」をタップ' },
        { id: 'figure', hint: 'まず人物をタップ' },
      ],
      gesture: 'tap',
      praise: 'ポーズが変わった！',
      done: (c) => anyFig(c, (f, b) => !!b && f.pose.preset !== b.pose.preset),
    },
    {
      title: '手足を曲げよう',
      hint: '手や足の点を、指で動かす',
      targets: [
        { id: 'joint-handle', hint: '手や足の点を、指で動かす' },
        { id: 'pose-joint', hint: '「関節を手で調整する」をタップ' },
        { id: 'tool-pose', hint: '「ポーズ」をタップ' },
        { id: 'figure', hint: 'まず人物をタップ' },
      ],
      gesture: 'drag',
      praise: '曲がった！終わったら「終了」',
      done: (c) => anyFig(c, (f, b) => !!f.pose.custom && !b?.pose.custom),
    },
    {
      title: '向きを反対にしよう',
      targets: [
        { id: 'view-flip', hint: '「左右を反転」をタップ' },
        { id: 'tool-view', hint: '「向き」をタップ' },
        { id: 'joint-done', hint: '関節の調整を「終了」' },
        { id: 'figure', hint: 'まず人物をタップ' },
      ],
      gesture: 'tap',
      praise: '向きが変わった！正面や横向きも選べるよ',
      done: (c) => someFigChanged(c, (f, b) => f.view !== b.view || f.flipX !== b.flipX),
    },
    {
      title: '胸から上だけにしよう',
      targets: [
        { id: 'framing-bust', hint: '「バストアップ」をタップ' },
        { id: 'tool-framing', hint: '「範囲」をタップ' },
        { id: 'joint-done', hint: '関節の調整を「終了」' },
        { id: 'figure', hint: 'まず人物をタップ' },
      ],
      gesture: 'tap',
      praise: 'バストアップになった！',
      done: (c) => someFigChanged(c, (f, b) => f.framing !== b.framing),
    },
    {
      title: '誰なのかを決めよう',
      targets: [
        { id: 'char-B', hint: 'B（そうた）をタップ' },
        { id: 'tool-fig-char', hint: '「キャラ」をタップ' },
        { id: 'joint-done', hint: '関節の調整を「終了」' },
        { id: 'figure', hint: 'まず人物をタップ' },
      ],
      gesture: 'tap',
      praise: '頭の記号で、誰なのかがChatGPTに伝わるよ',
      done: (c) => someFigChanged(c, (f, b) => !!f.characterId && f.characterId !== b.characterId),
    },
  ],
};

// ---------- パーツ ----------
const PART: Course = {
  id: 'part',
  name: 'パーツ',
  summary: '顔・目・口・手・足のアップ',
  minutes: 3,
  create: () => practice('練習：パーツ', 't1'),
  coach: true,
  steps: [
    {
      title: 'パーツを置こう',
      hint: '「手（開く）」をタップ',
      targets: [
        { id: 'kind-hand-open', hint: '「手（開く）」をタップ' },
        { id: 'add-part', hint: '「パーツ」をタップ' },
      ],
      gesture: 'tap',
      praise: '置けた！口や目だけのアップにも使えるよ',
      done: (c) => Object.keys(c.doc.parts).length > Object.keys(c.base.parts).length,
    },
    {
      title: '種類を変えよう',
      hint: '「手（指さす）」をタップ',
      targets: [
        { id: 'kind-hand-point', hint: '「手（指さす）」をタップ' },
        { id: 'tool-part-kind', hint: '「種類」をタップ' },
        { id: 'part', hint: 'まずパーツをタップ' },
      ],
      gesture: 'tap',
      praise: '指さす手になった！',
      done: (c) => somePartChanged(c, (p, b) => p.kind !== b.kind),
    },
    {
      title: '大きくしよう',
      targets: [
        { id: 'handle-scale', hint: '角の■を引っぱる' },
        { id: 'part', hint: 'まずパーツをタップ' },
      ],
      gesture: 'drag',
      praise: '上の丸いつまみで、かたむけることもできるよ',
      done: (c) => somePartChanged(c, (p, b) => Math.abs(p.scale - b.scale) > 0.01 || Math.abs(p.rotation - b.rotation) > 1),
    },
    {
      title: '左右を反対にしよう',
      targets: [
        { id: 'tool-flip', hint: '「反転」をタップ' },
        { id: 'part', hint: 'まずパーツをタップ' },
      ],
      gesture: 'tap',
      praise: '右手と左手が入れかわった！',
      done: (c) => somePartChanged(c, (p, b) => p.flipX !== b.flipX),
    },
    {
      title: '誰の手か決めよう',
      targets: [
        { id: 'char-B', hint: 'B（そうた）をタップ' },
        { id: 'tool-part-char', hint: '「キャラ」をタップ' },
        { id: 'part', hint: 'まずパーツをタップ' },
      ],
      gesture: 'tap',
      praise: '誰の手かが、ChatGPTに伝わるよ',
      done: (c) => somePartChanged(c, (p, b) => !!p.characterId && p.characterId !== b.characterId),
    },
  ],
};

// ---------- 吹き出し ----------
const BUBBLE: Course = {
  id: 'bubble',
  name: '吹き出し',
  summary: '置く・しっぽ・形・話者',
  minutes: 3,
  create: () => {
    const doc = practice('練習：吹き出し', 't1');
    const pg = doc.pageOrder[0];
    const c = centerOf(doc, doc.pages[pg].panelIds[0]);
    addFigure(doc, pg, { x: c.x - 150, y: c.y + 60 }, doc.characters[0].id);
    addFigure(doc, pg, { x: c.x + 150, y: c.y + 60 }, doc.characters[1].id);
    return doc;
  },
  coach: true,
  steps: [
    {
      title: '吹き出しを置こう',
      targets: [{ id: 'add-bubble', hint: '「吹き出し」をタップ' }],
      gesture: 'tap',
      praise: '置けた！',
      done: (c) => Object.keys(c.doc.bubbles).length > Object.keys(c.base.bubbles).length,
    },
    {
      title: '頭の近くへ動かそう',
      targets: [{ id: 'bubble', hint: '吹き出しを指で引っぱる' }],
      gesture: 'drag',
      praise: 'まわりの■で、大きさも変えられるよ',
      done: (c) => someBubbleChanged(c, (p, b) => Math.abs(p.x - b.x) + Math.abs(p.y - b.y) + Math.abs(p.w - b.w) + Math.abs(p.h - b.h) > 4),
    },
    {
      title: 'しっぽを向けよう',
      targets: [
        { id: 'handle-tail', hint: 'しっぽの先の点を、話す人の口へ' },
        { id: 'bubble', hint: 'まず吹き出しをタップ' },
      ],
      gesture: 'drag',
      praise: '誰が話しているか、ひと目で分かるね',
      done: (c) => someBubbleChanged(c, (p, b) => Math.abs(p.tail.x - b.tail.x) + Math.abs(p.tail.y - b.tail.y) > 4),
    },
    {
      title: '叫びの形にしよう',
      hint: '「ギザギザ」をタップ',
      targets: [
        { id: 'shape-jagged', hint: '「ギザギザ」をタップ' },
        { id: 'tool-shape', hint: '「形」をタップ' },
        { id: 'bubble', hint: 'まず吹き出しをタップ' },
      ],
      gesture: 'tap',
      praise: 'ギザギザは叫び。雲形は心の声に使うよ',
      done: (c) => someBubbleChanged(c, (p, b) => p.shape !== b.shape),
    },
    {
      title: '話す人を決めよう',
      targets: [
        { id: 'char-A', hint: 'A（DAOちゃん）をタップ' },
        { id: 'tool-speaker', hint: '「セリフ」をタップ' },
        { id: 'bubble', hint: 'まず吹き出しをタップ' },
      ],
      gesture: 'tap',
      praise: 'セリフはここで入れても、テキストネームで伝えてもOK。画像ネームには文字を描かないよ',
      done: (c) => someBubbleChanged(c, (p, b) => p.speakerId !== b.speakerId || !!p.narration !== !!b.narration),
    },
    {
      title: 'しっぽを反対側にしよう',
      targets: [
        { id: 'tool-flip', hint: '「反転」をタップ' },
        { id: 'bubble', hint: 'まず吹き出しをタップ' },
      ],
      gesture: 'tap',
      praise: '話す人が反対側にいるときに使うよ',
      done: (c) => someBubbleChanged(c, (p, b) => p.flipX !== b.flipX),
    },
  ],
};


// ---------- コマ・ページ用の判定 ----------
const panelsOf = (d: ProjectDoc) => {
  const pg = d.pages[d.pageOrder[0]];
  return pg ? pg.panelIds.map((id) => d.panels[id]).filter(Boolean) : [];
};
const somePanelChanged = (c: LessonCtx, fn: (now: import('./types').Panel, before: import('./types').Panel) => boolean) =>
  panelsOf(c.doc).some((p) => {
    const b = c.base.panels[p.id];
    return !!b && fn(p, b);
  });
const pointsKey = (ps: { x: number; y: number }[]) => ps.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ');
/** 選んでから、のときの共通の候補 */
const PANEL_PICK: LessonTarget = { id: 'panel', hint: 'コマの何もない所をタップ' };
const DONE_FIRST: LessonTarget[] = [
  { id: 'shape-done', hint: '「終了」をタップ' },
  { id: 'tool-done', hint: '「完了」で、いったん選ぶのをやめる' },
];

// ---------- コマ ----------
const PANEL: Course = {
  id: 'panel',
  name: 'コマ',
  summary: 'テンプレート・形・足す消す・拡大・カメラ・断ち切り・メモ',
  minutes: 5,
  coach: true,
  create: () => practice('練習：コマ', 't2-v'),
  steps: [
    {
      title: 'テンプレートで割ろう',
      hint: '好きなコマ割りをタップ',
      targets: [
        { id: 'page-template', hint: '「コマ割りテンプレート」をタップ' },
        { id: 'tool-page', hint: '「ページ」をタップ' },
        ...DONE_FIRST,
      ],
      gesture: 'tap',
      praise: 'コマ割りが変わった！あとから形も変えられるよ',
      done: (c) => panelsOf(c.doc).map((p) => p.id).join() !== panelsOf(c.base).map((p) => p.id).join(),
    },
    {
      title: 'コマの形を変えよう',
      targets: [
        { id: 'panel-vertex', hint: '角の●を指で引っぱる' },
        { id: 'panel-shape', hint: '「形」をタップ' },
        PANEL_PICK,
      ],
      gesture: 'drag',
      praise: '斜めのコマもつくれるよ。終わったら「終了」',
      done: (c) => somePanelChanged(c, (p, b) => pointsKey(p.points) !== pointsKey(b.points)),
    },
    {
      title: 'コマを足そう',
      targets: [{ id: 'add-panel', hint: '「コマ」をタップ' }, ...DONE_FIRST],
      gesture: 'tap',
      praise: '足せた！大きさは角の■で変えられるよ',
      done: (c) => panelsOf(c.doc).length > panelsOf(c.base).length,
    },
    {
      title: 'いらないコマを消そう',
      targets: [
        { id: 'trash-panel', hint: 'ゴミ箱をタップ' },
        { id: 'shape-done', hint: '「終了」をタップ' },
        PANEL_PICK,
      ],
      gesture: 'tap',
      praise: '消せた！↶ で戻すこともできるよ',
      done: (c) => panelsOf(c.doc).length < panelsOf(c.base).length,
    },
    {
      title: '1コマを大きく編集しよう',
      targets: [
        { id: 'panel-zoom', hint: '「拡大」をタップ' },
        { id: 'shape-done', hint: '「終了」をタップ' },
        PANEL_PICK,
      ],
      gesture: 'tap',
      praise: '上の ＜ ＞ で、となりのコマへ移れるよ',
      done: (c) => c.signals.has('panel-open'),
    },
    {
      title: 'カメラを決めよう',
      hint: '「俯瞰」をタップ',
      targets: [
        { id: 'camera-high', hint: '「俯瞰」をタップ' },
        { id: 'more-camera', hint: '「カメラ」をタップ' },
        { id: 'tool-more', hint: '「その他」をタップ' },
        { id: 'shape-done', hint: '「終了」をタップ' },
        PANEL_PICK,
      ],
      gesture: 'tap',
      praise: '絵は変わらないけど、ChatGPTに「上から見下ろす」と伝わるよ',
      done: (c) => somePanelChanged(c, (p, b) => (p.camera ?? '') !== (b.camera ?? '') && !!p.camera),
    },
    {
      title: 'ページの端まで伸ばそう',
      hint: '伸ばしたい辺をタップ（上・左・右・下）',
      targets: [
        { id: 'bleed-top', hint: '「上」をタップ' },
        { id: 'more-bleed', hint: '「断ち切り」をタップ' },
        { id: 'tool-more', hint: '「その他」をタップ' },
        PANEL_PICK,
      ],
      gesture: 'tap',
      praise: '断ち切りで、迫力のあるコマになるよ',
      done: (c) => somePanelChanged(c, (p, b) => pointsKey(p.points) !== pointsKey(b.points)),
    },
    {
      title: 'コマのメモを書こう',
      targets: [
        { id: 'textname-save', hint: '「Aが振り向く」のように書いて、とじる' },
        { id: 'more-textname', hint: '「テキストネーム（このコマのメモ）」をタップ' },
        { id: 'tool-more', hint: '「その他」をタップ' },
        PANEL_PICK,
      ],
      gesture: 'tap',
      praise: '絵にできないことは、メモでChatGPTに伝えよう',
      done: (c) => somePanelChanged(c, (p, b) => p.textName.trim() !== b.textName.trim() && p.textName.trim().length > 0),
    },
  ],
};

// ---------- ページ ----------
const PAGE: Course = {
  id: 'page',
  name: 'ページ',
  summary: '足す・比率・となりへ・複製・並べ替え・消す・書き出し',
  minutes: 4,
  coach: true,
  start: 'project',
  create: () => {
    const doc = practice('練習：ページ', 't3-v');
    // 比率を変える手順のために、原稿風から始める
    changeAspect(doc, doc.pageOrder[0], 'manuscript');
    return doc;
  },
  steps: [
    {
      title: 'ページを足そう',
      hint: '好きなコマ割りをタップ',
      targets: [{ id: 'page-add', hint: '「ページを追加」をタップ' }, { id: 'back-btn', hint: '「＜」でページ一覧へ' }],
      gesture: 'tap',
      praise: '2ページになった！',
      done: (c) => c.doc.pageOrder.length > c.base.pageOrder.length,
    },
    {
      title: 'ページの形を変えよう',
      hint: '「9:16」をタップ',
      targets: [
        { id: 'aspect-9:16', hint: '「9:16」をタップ' },
        { id: 'page-aspect', hint: '「ページの比率」をタップ' },
        { id: 'tool-page', hint: '「ページ」をタップ' },
        { id: 'tool-done', hint: '「完了」で、いったん選ぶのをやめる' },
      ],
      gesture: 'tap',
      praise: 'スマホで読むマンガは縦長の 9:16 がおすすめ',
      done: (c) => c.doc.pageOrder.some((id) => c.base.pages[id] && c.doc.pages[id].aspectId !== c.base.pages[id].aspectId),
    },
    {
      title: 'となりのページへ',
      targets: [{ id: 'page-next-arrow', hint: '「＞」をタップ' }],
      gesture: 'tap',
      praise: '＜ ＞ でページを行き来できるよ',
      done: (c) => c.signals.has('page-move'),
    },
    {
      title: 'ページを複製しよう',
      targets: [
        { id: 'page-dup', hint: '「複製する」をタップ' },
        { id: 'page-menu', hint: '「…」をタップ' },
        { id: 'back-btn', hint: '「＜」でページ一覧へ' },
      ],
      gesture: 'tap',
      praise: '似たページは、複製してから直すと早いよ',
      done: (c) => c.doc.pageOrder.length > c.base.pageOrder.length,
    },
    {
      title: '順番を入れかえよう',
      targets: [
        { id: 'page-next', hint: '「1つ後ろへ移動」をタップ' },
        { id: 'page-menu', hint: '「…」をタップ' },
        { id: 'back-btn', hint: '「＜」でページ一覧へ' },
      ],
      gesture: 'tap',
      praise: '入れかわった！',
      done: (c) => c.doc.pageOrder.length === c.base.pageOrder.length && c.doc.pageOrder.join() !== c.base.pageOrder.join(),
    },
    {
      title: 'ページを消そう',
      targets: [
        { id: 'confirm-ok', hint: '「削除する」をタップ' },
        { id: 'page-delete', hint: '「削除する」をタップ' },
        { id: 'page-menu', hint: '「…」をタップ' },
        { id: 'back-btn', hint: '「＜」でページ一覧へ' },
      ],
      gesture: 'tap',
      praise: '消せた！直後なら ↶ で戻せるよ',
      done: (c) => c.doc.pageOrder.length < c.base.pageOrder.length,
    },
    {
      title: '書き出しを見てみよう',
      targets: [
        { id: 'project-export', hint: '「書き出し」をタップ' },
        { id: 'project-menu', hint: '「…」をタップ' },
        { id: 'back-btn', hint: '「＜」でページ一覧へ' },
      ],
      gesture: 'tap',
      praise: 'ここから作画AI（ChatGPT・Nano Banana 3）用の資料とMANGA MASTER BASE用のファイルを出せるよ',
      done: (c) => c.signals.has('export'),
    },
  ],
};

// ---------- 見本をまねして作ろう（応用） ----------
const partsIn = (d: ProjectDoc, panelId: string | undefined) => (panelId ? Object.values(d.parts).filter((p) => p.panelId === panelId) : []);
/** 読む順で index 番目のコマにいる、記号 label のキャラの人物 */
const figOf = (c: LessonCtx, index: number, label: 'A' | 'B') => {
  const panelId = tutorialPanels(c.doc)[index];
  const ch = c.doc.characters.find((x) => x.label === label);
  if (!panelId || !ch) return undefined;
  return Object.values(c.doc.figures).find((f) => f.panelId === panelId && f.characterId === ch.id);
};
const CHAR_NAME = { A: 'DAOちゃん', B: 'そうた' } as const;
const POSE_TAB: Record<string, string> = { 'sit-chair': 'sit', 'scratch-head': 'stand', peek: 'stand', 'show-phone': 'gesture', 'hands-hips': 'stand', 'point-self': 'gesture', point: 'stand' };
const POSE_NAME: Record<string, string> = { 'sit-chair': '椅子に座る', 'scratch-head': '頭をかく', peek: 'のぞきこむ', 'show-phone': 'スマホを見せる', 'hands-hips': '腰に手', 'point-self': '自分を指さす', point: '指さす' };
const TAB_NAME: Record<string, string> = { stand: '立ち', sit: '座る', gesture: 'しぐさ' };

/** 「○を置く」「○を△に」の2つのチェック */
function placeAndPose(index: number, label: 'A' | 'B', pose: string): LessonCheck[] {
  const who = `${CHAR_NAME[label]}（${label}）`;
  return [
    {
      label: `${who}を置く`,
      done: (c) => !!figOf(c, index, label),
      targets: [
        { id: `char-${label}`, hint: `「${label} ${CHAR_NAME[label]}」をタップ` },
        { id: 'add-figure', hint: '「人物」をタップ' },
        { id: 'tool-done', hint: '「完了」で、いったん選ぶのをやめる' },
      ],
      gesture: 'tap',
    },
    {
      label: `${CHAR_NAME[label]}を「${POSE_NAME[pose]}」に`,
      done: (c) => figOf(c, index, label)?.pose.preset === pose,
      targets: [
        { id: `pose-${pose}`, hint: `「${POSE_NAME[pose]}」をタップ` },
        { id: `posecat-${POSE_TAB[pose]}`, hint: `「${TAB_NAME[POSE_TAB[pose]]}」をタップ` },
        { id: 'tool-pose', hint: '「ポーズ」をタップ' },
        { id: 'figure', hint: `${CHAR_NAME[label]}をタップ` },
      ],
      gesture: 'tap',
    },
  ];
}

const allChecked = (st: { checks?: LessonCheck[] }) => (c: LessonCtx) => (st.checks ?? []).every((k) => k.done(c));
function checklistStep(st: Omit<LessonStep, 'done'>): LessonStep {
  return { ...st, done: allChecked(st) };
}

const SAMPLE: Course = {
  id: 'sample',
  name: '見本をまねして作ろう',
  summary: 'DAOちゃんとそうたの1ページを、8つの手順で',
  minutes: 15,
  create: createTutorialProject,
  sampleImage: '/samples/sample2-name.png',
  coach: true,
  steps: [
    checklistStep({
      title: 'コマを割ろう',
      go: { kind: 'template' },
      goLabel: 'テンプレートを開く',
      praise: '5コマになった！',
      checks: [
        {
          label: 'テンプレート「1＋2＋1＋1」を選ぶ',
          done: (c) => tutorialPanels(c.doc).length >= 5,
          targets: [{ id: 'tpl-t5-c', hint: '「1＋2＋1＋1」をタップ' }],
          hint: '「テンプレートを開く」をタップ',
          gesture: 'tap',
        },
      ],
    }),
    checklistStep({
      title: '1コマ目：声をかける',
      go: { kind: 'panel', index: 0 },
      goLabel: '1コマ目へ',
      textName: 'Bはパソコンの前のいすに座り、ふり向いてきょとん。Aは立って、頭の後ろに手をやってにこにこ。\nA「そうたくん、マンガ描いてみたいって言ってたよね？」\nA「わたし、いいもの見つけたんだ」',
      praise: '1コマ目、完成！',
      checks: [...placeAndPose(0, 'B', 'sit-chair'), ...placeAndPose(0, 'A', 'scratch-head')],
    }),
    checklistStep({
      title: '2コマ目：スマホを見せる',
      go: { kind: 'panel', index: 1 },
      goLabel: '2コマ目へ',
      textName: 'バストアップ。Aがスマホの画面を見せ、Bがのぞきこむ。\nA「これこれ」',
      praise: '2コマ目、完成！',
      checks: [...placeAndPose(1, 'B', 'peek'), ...placeAndPose(1, 'A', 'show-phone')],
    }),
    checklistStep({
      title: '3コマ目：手のアップ',
      go: { kind: 'panel', index: 2 },
      goLabel: '3コマ目へ',
      textName: 'Aの手とスマホのアップ。画面は白いまま。\nA「コマを割って、人形を置くだけ。絵はAIが描いてくれるの」',
      praise: 'スマホは絵にせず、メモで伝えればOK',
      checks: [
        {
          label: '手のパーツを置く',
          done: (c) => partsIn(c.doc, tutorialPanels(c.doc)[2]).length >= 1,
          targets: [
            { id: 'kind-hand-grab', hint: '「手（つかむ）」をタップ' },
            { id: 'add-part', hint: '「パーツ」をタップ' },
            { id: 'tool-done', hint: '「完了」で、いったん選ぶのをやめる' },
          ],
          gesture: 'tap',
        },
        {
          label: 'DAOちゃん（A）の手にする',
          done: (c) => {
            const a = c.doc.characters.find((x) => x.label === 'A');
            return partsIn(c.doc, tutorialPanels(c.doc)[2]).some((p) => p.characterId === a?.id);
          },
          targets: [
            { id: 'char-A', hint: '「A DAOちゃん」をタップ' },
            { id: 'tool-part-char', hint: '「キャラ」をタップ' },
            { id: 'part', hint: '手のパーツをタップ' },
          ],
          gesture: 'tap',
        },
      ],
    }),
    checklistStep({
      title: '4コマ目：そうたの想像',
      go: { kind: 'panel', index: 3 },
      goLabel: '4コマ目へ',
      textName: 'Bの想像のシーン（コマのふちはもくもくの想像の形）。ベレー帽をかぶり、ペンを持ってドヤ顔のB。まわりに原稿の山とキラキラ。セリフなし。',
      praise: '絵にできないことは、メモで伝えるのがコツ',
      checks: [
        ...placeAndPose(3, 'B', 'hands-hips'),
        {
          label: 'コマのメモに「想像のシーン」と書く',
          done: (c) => {
            const id = tutorialPanels(c.doc)[3];
            return !!id && c.doc.panels[id].textName.trim().length > 0;
          },
          targets: [
            { id: 'textname-save', hint: '「想像のシーン。ベレー帽・ペン・原稿の山」と書いて、とじる' },
            { id: 'more-textname', hint: '「テキストネーム（このコマのメモ）」をタップ' },
            { id: 'tool-more', hint: '「その他」をタップ' },
            { id: 'tool-done', hint: '「完了」で、いったん選ぶのをやめる' },
            { id: 'tpanel-3', hint: 'このコマの、何もない所をタップ' },
          ],
          gesture: 'tap',
        },
      ],
    }),
    checklistStep({
      title: '5コマ目：今日からマンガ家',
      go: { kind: 'panel', index: 4 },
      goLabel: '5コマ目へ',
      textName: 'Bが自分を指さしてあせって驚く。Aはにっこりして、Bを指さす。\nB「えっ…ボクにも描けるの！？」\nA「今日から、そうたくんもマンガ家だよ」',
      praise: '5コマ全部そろった！',
      checks: [...placeAndPose(4, 'B', 'point-self'), ...placeAndPose(4, 'A', 'point')],
    }),
    checklistStep({
      title: '吹き出しを置こう',
      go: { kind: 'page' },
      goLabel: 'ページ全体へ',
      praise: 'セリフはテキストネームで、ChatGPTに伝えるよ',
      checks: [
        {
          label: '吹き出しを6つ置く（1コマ目に2つ、2・3コマ目に1つ、5コマ目に2つ）',
          done: (c) => Object.values(c.doc.bubbles).filter((b) => b.pageId === c.doc.pageOrder[0]).length >= 6,
          targets: [
            { id: 'add-bubble', hint: '「吹き出し」をタップして、話す人の近くへ' },
            { id: 'tool-done', hint: '「完了」で、いったん選ぶのをやめる' },
          ],
          gesture: 'tap',
        },
        {
          label: '全部の吹き出しの話者を決める',
          done: (c) => {
            const bs = Object.values(c.doc.bubbles).filter((b) => b.pageId === c.doc.pageOrder[0]);
            return bs.length >= 6 && bs.every((b) => b.speakerId || b.narration);
          },
          targets: [
            { id: 'char-A', hint: '話す人（A か B）をタップ' },
            { id: 'tool-speaker', hint: '「セリフ」をタップ' },
            { id: 'bubble', hint: '話者がまだの吹き出しをタップ' },
          ],
          hint: '話す人（A か B）をタップ',
          gesture: 'tap',
        },
      ],
    }),
    checklistStep({
      title: '書き出して見比べよう',
      go: { kind: 'export' },
      goLabel: '書き出しへ',
      praise: '1ページ完成！お手本と見比べてみよう',
      checks: [
        {
          label: '書き出し画面を開く',
          done: (c) => c.signals.has('export'),
          hint: '「書き出しへ」をタップ',
        },
      ],
    }),
  ],
};


/** 一覧に出す順 */
export const COURSES: Course[] = [
  COMMON,
  FIGURE,
  PART,
  BUBBLE,
  PANEL,
  PAGE,
  SAMPLE,
];

export const courseById = (id: CourseId | undefined) => COURSES.find((c) => c.id === (id ?? 'sample')) ?? SAMPLE;
