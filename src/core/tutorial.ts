// ============================================================
// チュートリアル「見本をまねして作ろう：今日からマンガ家」
// 練習用の作品の作り方と、手順ごとの「できたか」の判定。画面に依存しない。
// A：DAOちゃん（教える側）／B：そうた（教わる側）。1ページ・5コマ（1＋2＋1＋1）
// ============================================================
import { panelLabels, readingOrder } from './labels';
import { addCharacter, changeAspect, createProject } from './ops';
import type { ProjectDoc } from './types';

export const TUTORIAL_NAME = '練習：今日からマンガ家';
export const TUTORIAL_SAMPLE_IMAGE = '/samples/sample2-name.png';
export const TUTORIAL_SAMPLE_PROJECT = '/samples/sample2-project.json';

export interface TutorialStep {
  title: string;
  /** やること（1行ずつ） */
  todo: string[];
  /** このコマのテキストネーム（あれば） */
  textName?: string;
  /** 帯のボタン：どこへ行くか（コマの番号は読む順で0から） */
  go?: { kind: 'template' } | { kind: 'panel'; index: number } | { kind: 'page' } | { kind: 'export' };
  goLabel?: string;
  /** できたかどうか */
  done: (doc: ProjectDoc) => boolean;
}

/** 1ページ目のコマを読む順に */
export function tutorialPanels(doc: ProjectDoc): string[] {
  const page = doc.pages[doc.pageOrder[0]];
  if (!page) return [];
  return readingOrder(page.panelIds.map((id) => doc.panels[id]).filter(Boolean));
}

export function tutorialPanelLabel(doc: ProjectDoc, index: number): string {
  const page = doc.pages[doc.pageOrder[0]];
  const ids = tutorialPanels(doc);
  if (!page || !ids[index]) return `${index + 1}コマ目`;
  return panelLabels(page.panelIds.map((id) => doc.panels[id])).get(ids[index]) ?? `${index + 1}コマ目`;
}

const figsIn = (doc: ProjectDoc, panelId: string | undefined) =>
  panelId ? Object.values(doc.figures).filter((f) => f.panelId === panelId) : [];
const partsIn = (doc: ProjectDoc, panelId: string | undefined) =>
  panelId ? Object.values(doc.parts).filter((p) => p.panelId === panelId) : [];
/** そのコマに、キャラの決まった人物が n 人以上 */
const peopleIn = (doc: ProjectDoc, index: number, n: number) => {
  const ids = tutorialPanels(doc);
  return ids.length >= 5 && figsIn(doc, ids[index]).filter((f) => f.characterId).length >= n;
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: 'コマを割る',
    todo: ['「テンプレートを開く」で「1＋2＋1＋1」を選ぶ', '上から 横長1つ → 2つ → 横長 → 横長 の5コマになればOK'],
    go: { kind: 'template' },
    goLabel: 'テンプレートを開く',
    done: (d) => tutorialPanels(d).length >= 5,
  },
  {
    title: '1コマ目：2人を置く',
    todo: [
      '「人物」でB（そうた）を置き、ポーズ「座る → 椅子に座る」。コマの左へ',
      'もう一度「人物」でA（DAOちゃん）を置き、ポーズ「立ち → 頭をかく」。コマの右へ',
      '向きは「向き」、大きさは角の●で調整',
    ],
    textName: 'Bはパソコンの前のいすに座り、ふり向いてきょとん。Aは立って、頭の後ろに手をやってにこにこ。\nA「そうたくん、マンガ描いてみたいって言ってたよね？」\nA「わたし、いいもの見つけたんだ」',
    go: { kind: 'panel', index: 0 },
    goLabel: '1コマ目へ',
    done: (d) => peopleIn(d, 0, 2),
  },
  {
    title: '2コマ目（2段目の右）：スマホを見せる',
    todo: ['B（そうた）を左に置き、ポーズ「立ち → のぞきこむ」', 'A（DAOちゃん）を右に置き、ポーズ「しぐさ → スマホを見せる」', '「範囲」でバストアップにすると、コマに大きく入ります'],
    textName: 'バストアップ。Aがスマホの画面を見せ、Bがのぞきこむ。\nA「これこれ」',
    go: { kind: 'panel', index: 1 },
    goLabel: '2コマ目へ',
    done: (d) => peopleIn(d, 1, 2),
  },
  {
    title: '3コマ目（2段目の左）：手のアップ',
    todo: ['「パーツ」で「手（つかむ）」を置き、大きくする', '「キャラ」でA（DAOちゃん）の手にする', 'スマホは絵にできないので、コマのメモに書きます'],
    textName: 'Aの手とスマホのアップ。画面は白いまま。\nA「コマを割って、人形を置くだけ。絵はAIが描いてくれるの」',
    go: { kind: 'panel', index: 2 },
    goLabel: '3コマ目へ',
    done: (d) => partsIn(d, tutorialPanels(d)[2]).length >= 1,
  },
  {
    title: '4コマ目：想像のシーン',
    todo: [
      'B（そうた）を置き、ポーズ「立ち → 腰に手」でドヤ顔に',
      'コマを選んで「その他 → テキストネーム（このコマのメモ）」に「想像のシーン。ベレー帽・ペン・原稿の山・キラキラ」と書く',
      '絵にできないことは、文字でChatGPTに伝えるのがコツです',
    ],
    textName: 'Bの想像のシーン（コマのふちはもくもくの想像の形）。ベレー帽をかぶり、ペンを持ってドヤ顔のB。まわりに原稿の山とキラキラ。セリフなし。',
    go: { kind: 'panel', index: 3 },
    goLabel: '4コマ目へ',
    done: (d) => {
      const id = tutorialPanels(d)[3];
      return peopleIn(d, 3, 1) && !!id && d.panels[id].textName.trim().length > 0;
    },
  },
  {
    title: '5コマ目：「今日からマンガ家だよ」',
    todo: ['B（そうた）を左に置き、ポーズ「しぐさ → 自分を指さす」', 'A（DAOちゃん）を右に置き、ポーズ「立ち → 指さす」。Bのほうへ向ける'],
    textName: 'Bが自分を指さしてあせって驚く。Aはにっこりして、Bを指さす。\nB「えっ…ボクにも描けるの！？」\nA「今日から、そうたくんもマンガ家だよ」',
    go: { kind: 'panel', index: 4 },
    goLabel: '5コマ目へ',
    done: (d) => peopleIn(d, 4, 2),
  },
  {
    title: '吹き出しを置く',
    todo: [
      'セリフの数だけ「吹き出し」を置く（1コマ目に2つ、2・3コマ目に1つずつ、5コマ目に2つ）',
      '吹き出しを選んで「セリフ」で話者（A か B）を決める',
      'セリフもそこで入れられます（画像ネームのPNGには文字を描かず、吹き出しは空のまま）',
    ],
    go: { kind: 'page' },
    goLabel: 'ページへ',
    done: (d) => {
      const bs = Object.values(d.bubbles).filter((b) => b.pageId === d.pageOrder[0]);
      return bs.length >= 6 && bs.every((b) => b.speakerId || b.narration);
    },
  },
  {
    title: '書き出して、お手本と見比べる',
    todo: ['「書き出しへ」で画像ネームを作る', '「お手本を見る」と見比べてみよう', '最後に、お手本の作品を開いて中身をのぞくこともできます'],
    go: { kind: 'export' },
    goLabel: '書き出しへ',
    done: () => false,
  },
];

/** 練習用の作品：9:16、キャラ2人を登録済み */
export function createTutorialProject(): ProjectDoc {
  const doc = createProject(TUTORIAL_NAME);
  const pg = doc.pageOrder[0];
  changeAspect(doc, pg, '9:16');
  const dao = addCharacter(doc, 'DAOちゃん');
  const sota = addCharacter(doc, 'そうた');
  doc.characters.find((c) => c.id === dao)!.look = 'うさ耳、黒髪ロングで前髪の一部が白、白いポンポンのイヤリング';
  doc.characters.find((c) => c.id === sota)!.look = '明るい金髪のくせっ毛、丸メガネ、オリーブ色のジャケットにクリーム色のパーカー、茶色のチェックのパンツ';
  return doc;
}
