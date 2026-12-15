// ============================================================
// CHARACTER BASE からの受け渡し（1.21.0）
// CHARACTER BASE の「キャラをコピー（2アプリ共通）」で作った文を貼り付けると、
// 作品のキャスト（または選んだキャラ）を、名前と「見た目の目印」つきでキャラ登録する。
// 画像は入っていない（参照画像は今までどおり作画AIに渡すときに添付する）。
// 文の形は CHARACTER BASE の src/lib/handoff.ts と同じ（目印の行で囲んだ JSON 1行）。
// ============================================================
import { addCharacter, updateCharacter } from './ops';
import type { ProjectDoc } from './types';

export const CB_BEGIN = '<<<CHARACTER-BASE-HANDOFF v1>>>';
export const CB_END = '<<<END CHARACTER-BASE-HANDOFF>>>';

export interface CbChar {
  id: string;
  name: string;
  look: string;
  isSample: boolean;
}
export interface CbWork {
  id: string;
  title: string;
  characterIds: string[];
}
export interface CbHandoff {
  characters: CbChar[];
  works: CbWork[];
}

type Row = Record<string, unknown>;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Row[]) : []);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * 見た目の目印に使う項目（CHARACTER BASE の項目名）と、前に付ける言葉。
 * 1.31.0：服（基本衣装）は入れない。服は場面で着替えるので、コマごとの「服装」で伝える（エプロンが全ページに描かれた反省）
 */
const LOOK_FIELDS: [string, string][] = [
  ['hairColor', '髪'],
  ['hairStyle', '髪型'],
  ['eyeColor', '目'],
  ['accessory', '小物'],
];
/** 長い説明は最初のひと区切りだけ（16文字まで） */
const short = (v: string) => {
  const first = v.replace(/\s+/g, ' ').trim().split(/[。\n、,，]/)[0].trim();
  return Array.from(first).length > 16 ? Array.from(first).slice(0, 15).join('') + '…' : first;
};

/**
 * 基本の設定（派生デザイン・世界線でないもの）から、見た目の目印を作る（80文字まで）。
 * 「作画時に必ず維持する特徴」があれば先に置く（どのページでも描くもの）。そのあとに髪・目・小物。
 */
export function lookFrom(settings: Row[], characterId: string): string {
  const base = new Map(
    settings
      .filter((s) => s.characterId === characterId && !s.variantId && !s.worldId && str(s.value).trim())
      .map((s) => [str(s.fieldKey), str(s.value)] as const),
  );
  const keep = base.get('mustKeep')?.replace(/\s*\n+\s*/g, '／').replace(/\s+/g, ' ').trim();
  const parts = [...(keep ? [keep] : []), ...LOOK_FIELDS.filter(([k]) => base.has(k)).map(([k, w]) => `${w}：${short(base.get(k)!)}`)];
  const out = parts.join('／');
  return Array.from(out).length > 80 ? Array.from(out).slice(0, 79).join('') + '…' : out;
}

/** 貼り付けた文を読む。読めないときは、やさしい言葉の Error を投げる */
export function parseCbHandoff(text: string): CbHandoff {
  const t = text.replace(/\r\n?/g, '\n');
  const a = t.indexOf(CB_BEGIN);
  const b = t.indexOf(CB_END);
  if (a < 0 || b < a) throw new Error('CHARACTER BASE の「キャラをコピー」でコピーした文ではないようです。もう一度コピーしてから貼り付けてください。');
  let p: Row;
  try {
    p = JSON.parse(t.slice(a + CB_BEGIN.length, b).trim());
  } catch {
    throw new Error('貼り付けた文の途中が欠けているようです。もう一度コピーしてから貼り付けてください。');
  }
  if (p.app !== 'CHARACTER BASE' || p.kind !== 'handoff') throw new Error('CHARACTER BASE の受け渡しの文ではありません。');
  const stores = (p.stores ?? {}) as Row;
  const settings = rows(stores.character_settings);
  const characters: CbChar[] = rows(stores.characters)
    .filter((c) => str(c.id) && str(c.name) && !c.deletedAt)
    .map((c) => ({ id: str(c.id), name: str(c.name).trim(), look: lookFrom(settings, str(c.id)), isSample: !!c.isSample }));
  const ids = new Set(characters.map((c) => c.id));
  const cast = rows(stores.work_characters);
  const works: CbWork[] = rows(stores.works)
    .filter((w) => str(w.id) && !w.deletedAt)
    .map((w) => ({
      id: str(w.id),
      title: str(w.title) || '（名前のない作品）',
      characterIds: [...new Set(cast.filter((r) => r.workId === w.id && ids.has(str(r.characterId))).map((r) => str(r.characterId)))],
    }))
    .filter((w) => w.characterIds.length > 0);
  if (!characters.length) throw new Error('キャラが1人も入っていません。');
  return { characters, works };
}

/** 選んだキャラを登録する。同じ名前のキャラがいれば新しく作らず、目印が空のときだけ目印を入れる。登録・更新した数を返す */
export function registerCbCharacters(doc: ProjectDoc, chars: CbChar[]): { added: number; updated: number } {
  let added = 0, updated = 0;
  for (const c of chars) {
    const same = doc.characters.find((x) => x.name.trim() === c.name);
    if (same) {
      if (!same.look && c.look) {
        updateCharacter(doc, same.id, { look: c.look });
        updated++;
      }
      continue;
    }
    const id = addCharacter(doc, Array.from(c.name).slice(0, 30).join(''));
    if (c.look) updateCharacter(doc, id, { look: c.look });
    added++;
  }
  return { added, updated };
}
