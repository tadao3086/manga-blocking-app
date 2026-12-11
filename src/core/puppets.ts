// ============================================================
// 最初から入っているオリジナルキャラ「パペットマン」（3アプリ共通・配布版）
// 顔を描かない役者キャラ。だれの話にも使える。ID は3アプリで同じ（CHARACTER BASE → MMB の参照がつながるように）
// ============================================================
import { addCharacter, updateCharacter } from './ops';
import type { ProjectDoc } from './types';

export interface PuppetChar {
  id: string;
  name: string;
  /** 設定画（キャラクターシート） */
  sheet: string;
  /** MANGA BLOCKING の「見た目の目印」（80文字まで） */
  look: string;
  /** CHARACTER BASE の設定項目 */
  settings: Record<string, string>;
}

const COMMON = {
  face: '顔なし（目・鼻・口を描かない）',
  mustNot: '目・鼻・口を描かない。表情は顔で見せない',
  motion: '表情は頭の傾き・汗マーク・効果線で見せる（はっ＝頭のまわりに線、照れ＝汗マークと少しうつむく）',
  headRatio: '3〜4頭身くらい',
};

export const PUPPETS: PuppetChar[] = [
  {
    id: 'puppetman',
    name: 'パペットマン',
    sheet: '/puppets/puppetman.jpg',
    look: '顔なしの丸い頭・前髪がほんの少し・クルーネックのゆったりスウェットと長ズボン・厚底スニーカー',
    settings: {
      ...COMMON,
      catchcopy: 'どんな役でもこなす、顔のない役者',
      intro: '顔を描かない、どんな話にも出られるオリジナルキャラ。名前や役は、作品ごとに自由に決めてください。（最初から入っているキャラです）',
      hairStyle: 'つるんとした大きな丸い頭',
      bangs: '頭の前に、短い前髪がほんの少しだけ',
      bodyType: '細身。ぶかぶかの服',
      outfit: 'ゆったりしたクルーネックの長袖スウェット（袖口はリブ）と、ゆったりした長ズボン。厚底のスニーカー',
      silhouette: '大きな丸い頭と、ぶかぶかの服',
      mustKeep: '顔を描かない／前髪はほんの少しだけ／クルーネックのゆったりした服',
    },
  },
  {
    id: 'puppetman-girl',
    name: 'パペットマン（女の子Ver.）',
    sheet: '/puppets/puppetman-girl.jpg',
    look: '顔なし・あご丈のボブヘア・前髪が少し・クルーネックの長袖ロングワンピース・ソックスとスニーカー',
    settings: {
      ...COMMON,
      catchcopy: 'どんな役でもこなす、顔のない役者（女の子Ver.）',
      intro: '顔を描かない、どんな話にも出られるオリジナルキャラの女の子版。名前や役は、作品ごとに自由に決めてください。（最初から入っているキャラです）',
      hairStyle: 'あごの長さのボブヘア',
      bangs: '前髪がほんの少しだけ流れる',
      bodyType: '細身',
      outfit: 'クルーネックでふんわりした袖の長袖ロングワンピース（袖口はリブ）、白いソックス、ベルトで留めるスニーカー',
      silhouette: '丸いボブと、すその広がったワンピース',
      mustKeep: '顔を描かない／ボブヘア／前髪はほんの少しだけ／ロングワンピース',
    },
  },
];

// ---------------- MANGA BLOCKING：新しい作品には、最初から2人を登録しておく（2026-12-12 本人が決定） ----------------

/** まだ登録されていないパペットマンを、A・B… の順で登録する（使わないときは、キャラ登録から消せる） */
export function addDefaultPuppets(doc: ProjectDoc): ProjectDoc {
  for (const p of PUPPETS) {
    if (doc.characters.some((c) => c.name === p.name)) continue;
    updateCharacter(doc, addCharacter(doc, p.name), { look: p.look });
  }
  return doc;
}
