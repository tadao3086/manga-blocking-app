// クラウド保存の進め方（端末の保存場所・通信のしかたに依らない。テストしやすいように分けている）
// ・記録1件ずつに、サーバーが付けた通し番号（rev）と、前に合わせたときの中身を控えておく
// ・ほかの端末の変更を受け取ってから、この端末の変更を送る。送るときは「前に見た番号のまま」のときだけ書き込まれる
// ・両方の端末で同じ記録を直していたら、この端末の分を別の作品として残し、元の記録はサーバーの中身にする（どちらも消えない）
// ・片方で消し、片方で直していたら、直した方を残す
import { fpOf, pack, refsIn, sameContent, sha256, unpack } from './cloudData';

export type Row = Record<string, unknown>;
export interface BaseRow {
  key: string;
  rev: number;
  /** 合わせたときの、端末の中の記録の指紋（'' ＝まだ送っていない変更がある） */
  fp: string;
  /** 合わせたときの中身（画像は指紋だけ） */
  json: string;
}
export interface RemoteRow {
  key: string;
  rev: number;
  deleted: boolean;
  json: string;
}
export interface WriteOp {
  key: string;
  /** null なら消す */
  row: Row | null;
  /** 書き込む直前の、端末の中の記録の指紋。ちがっていたら書き込まない（その間に端末で直された） */
  expect: string | null;
}
/** 端末の中の作品 */
export interface LocalSide {
  /** 送る順・書き込む順 */
  stores: readonly string[];
  hasImage(store: string): boolean;
  read(key: string): Promise<Row | undefined>;
  /** 合わせる対象の記録を1件ずつ渡す（keys があれば、その中のものだけ） */
  each(fn: (key: string, row: Row) => void, keys?: Set<string>): Promise<void>;
  /** 書き込めた key を返す */
  write(ops: WriteOp[]): Promise<Set<string>>;
  /** 重なったとき、この端末の分を別に残すための記録（残さなくてよい種類なら null） */
  copyOf(key: string, row: Row): Promise<{ title: string; rows: { key: string; row: Row }[] } | null>;
  /** いま、ほかの端末の変更を取り込んでよいか（編集の途中なら false） */
  canPull(): boolean;
}
/** 前に合わせたときの控え */
export interface MemoSide {
  base(key: string): Promise<BaseRow | undefined>;
  baseKeys(): Promise<string[]>;
  setBase(rows: BaseRow[], removed: string[]): Promise<void>;
  clear(): Promise<void>;
  state(): Promise<{ cursor: number; epoch: string }>;
  setState(s: { cursor: number; epoch: string }): Promise<void>;
}
export interface PushRow {
  key: string;
  base: number;
  json?: string;
  blobs?: string[];
  deleted?: boolean;
}
export interface CloudSide {
  changes(since: number): Promise<{ epoch: string; fmt: number; cursor: number; more: boolean; rows: RemoteRow[] }>;
  have(hashes: string[]): Promise<string[]>;
  putBlob(hash: string, bytes: ArrayBuffer): Promise<void>;
  getBlob(hash: string): Promise<ArrayBuffer>;
  push(epoch: string, rows: PushRow[]): Promise<{ key: string; rev: number | null }[]>;
}
/** 置き場がいっぱい・大きすぎるとき（ほかの記録は続けて保存する） */
export class CloudFullError extends Error {}

const PUSH_ROWS = 20;
const PUSH_CHARS = 800_000;
/** 1件の大きさの上限（文字にしたときのバイト数） */
export const MAX_ROW_BYTES = 1_600_000;
const IMAGES_AT_ONCE = 4;

export interface SyncResult {
  /** ほかの端末から取り込んだ記録 */
  applied: string[];
  /** 重なったので別に残した作品の名前 */
  copies: string[];
  unsaved: number;
  unsavedReason: string | null;
  /** 編集中なので、取り込みを後回しにした変更がある */
  waiting: boolean;
}
export interface Dirty {
  all: boolean;
  keys: Set<string>;
}

export async function syncOnce(local: LocalSide, memo: MemoSide, cloud: CloudSide, dirty: Dirty, fmt: number, progress: (text: string) => void): Promise<SyncResult> {
  const out: SyncResult = { applied: [], copies: [], unsaved: 0, unsavedReason: null, waiting: false };
  const storeOf = (key: string) => key.slice(0, key.indexOf('/'));
  let st = await memo.state();

  const pull = async (): Promise<'ok' | 'stale'> => {
    const got: RemoteRow[] = [];
    let cursor = st.cursor;
    for (;;) {
      const r = await cloud.changes(cursor);
      if (r.fmt > fmt) throw new Error('ほかの端末のほうが新しい版です。アプリを開き直して、最新にしてください。');
      if (st.epoch !== r.epoch) {
        // はじめて・置き場が作り直された・別の MANGA MASTER BASE につないだ：控えを捨てて、最初から合わせる
        await memo.clear();
        dirty.all = true;
        st = { cursor: 0, epoch: r.epoch };
        await memo.setState(st);
        if (cursor !== 0) {
          cursor = 0;
          got.length = 0;
          continue;
        }
      }
      got.push(...r.rows);
      cursor = r.cursor;
      if (!r.more) break;
    }
    const latest = [...new Map(got.map((r) => [r.key, r])).values()].filter((r) => local.stores.includes(storeOf(r.key)));
    if (latest.length && !(await apply(latest))) return 'stale';
    st = { ...st, cursor };
    await memo.setState(st);
    return 'ok';
  };

  /** 全部取り込めたら true */
  const apply = async (rows: RemoteRow[]): Promise<boolean> => {
    interface Plan extends Omit<WriteOp, 'row'> {
      load: (() => Promise<Row>) | null; // 書き込む中身（null なら消す）
      write: boolean;
      base: BaseRow | null;
    }
    const plans: Plan[] = [];
    const copies: { key: string; row: Row }[] = [];
    const titles: string[] = [];
    for (const r of rows) {
      const base = await memo.base(r.key);
      if (base && base.rev >= r.rev) continue; // 自分が送ったもの
      const cur = await local.read(r.key);
      const expect = cur ? fpOf(cur) : null;
      const changed = base ? expect !== base.fp : !!cur;
      if (r.deleted) {
        if (cur && changed) plans.push({ key: r.key, expect, load: null, write: false, base: { key: r.key, rev: r.rev, fp: '', json: '' } });
        else plans.push({ key: r.key, expect, load: null, write: !!cur, base: null });
        continue;
      }
      const mine = cur && (changed || refsIn(r.json).length) ? await pack(cur) : null;
      const b: BaseRow = { key: r.key, rev: r.rev, fp: '', json: r.json };
      if (mine && mine.json === r.json) {
        plans.push({ key: r.key, expect, load: null, write: false, base: { ...b, fp: expect! } });
        continue;
      }
      if (cur && changed && mine && !sameContent(mine.json, r.json)) {
        const c = await local.copyOf(r.key, cur);
        if (c) {
          titles.push(c.title);
          copies.push(...c.rows);
        }
      }
      plans.push({ key: r.key, expect, load: () => unpack(r.json, async (h) => mine?.blobs.get(h) ?? cloud.getBlob(h)), write: true, base: b });
    }

    // 重なった分の控えを先に書く。そのあと、軽い記録 → 画像の順に、少しずつ書き込む
    if (!local.canPull()) return false;
    if (copies.length) {
      await local.write(copies.map((c) => ({ ...c, expect: null })));
      for (const c of copies) dirty.keys.add(c.key);
      out.copies.push(...titles);
      out.applied.push(...copies.map((c) => c.key));
    }
    const order = (p: Plan) => local.stores.indexOf(storeOf(p.key));
    plans.sort((a, b) => order(a) - order(b));
    const heavy = plans.filter((p) => p.load && local.hasImage(storeOf(p.key)));
    const groups = [plans.filter((p) => !heavy.includes(p))];
    for (let i = 0; i < heavy.length; i += IMAGES_AT_ONCE) groups.push(heavy.slice(i, i + IMAGES_AT_ONCE));
    let all = true;
    let done = 0;
    for (const g of groups) {
      const ops: WriteOp[] = [];
      for (const p of g) if (p.write) ops.push({ key: p.key, expect: p.expect, row: p.load ? await p.load() : null });
      if (!local.canPull()) return false;
      const wrote = ops.length ? await local.write(ops) : new Set<string>();
      const set: BaseRow[] = [];
      const gone: string[] = [];
      for (const p of g) {
        if (p.write && !wrote.has(p.key)) {
          all = false; // 取り込んでいる間に、この端末で直された。次の回でまとめ直す
          continue;
        }
        if (p.write) out.applied.push(p.key);
        if (!p.base) gone.push(p.key);
        else {
          const row = ops.find((o) => o.key === p.key)?.row;
          set.push(row ? { ...p.base, fp: fpOf(row) } : p.base);
          if (!row && !p.base.fp) dirty.keys.add(p.key); // 消さずに残した記録は、送り直す
        }
      }
      await memo.setBase(set, gone);
      done += g.length;
      if (heavy.length > IMAGES_AT_ONCE) progress(`ほかの端末の変更を受け取っています（${done}/${plans.length}）`);
    }
    return all;
  };

  /** ほかの端末が先に直していて、書き込めなかったものがあれば true */
  const push = async (prints: Map<string, string | null>): Promise<boolean> => {
    let conflict = false;
    let batch: (PushRow & { fp: string })[] = [];
    let chars = 0;
    const flush = async () => {
      if (!batch.length) return;
      const b = batch;
      batch = [];
      chars = 0;
      const res = await cloud.push(st.epoch, b.map(({ fp: _fp, ...x }) => x));
      const set: BaseRow[] = [];
      const gone: string[] = [];
      for (const [i, x] of b.entries()) {
        const rev = res[i]?.rev;
        if (rev == null) {
          conflict = true;
          dirty.keys.add(x.key);
        } else if (x.deleted) gone.push(x.key);
        else set.push({ key: x.key, rev, fp: x.fp, json: x.json! });
      }
      await memo.setBase(set, gone);
    };
    const keys = [...prints.keys()].sort((a, b) => local.stores.indexOf(storeOf(a)) - local.stores.indexOf(storeOf(b)));
    let done = 0;
    for (const key of keys) {
      const base = await memo.base(key);
      const fp = prints.get(key);
      if (fp === null ? !base : base?.fp === fp) continue;
      const row = fp === null ? undefined : await local.read(key);
      if (fp === null && (await local.read(key))) continue; // 合わせない作品になっただけで、消したのではない
      if (fp !== null && !row) {
        dirty.keys.add(key); // 見ている間に消された。次の回で送る
        continue;
      }
      if (!row) batch.push({ key, base: base!.rev, deleted: true, fp: '' });
      else {
        const p = await pack(row);
        const now = fpOf(row);
        const bytes = new TextEncoder().encode(p.json).length;
        try {
          if (bytes > MAX_ROW_BYTES) throw new CloudFullError('作品が大きすぎます。ページを分けた作品にしてください。');
          const known = new Set(refsIn(base?.json ?? ''));
          const ask = [...p.blobs.keys()].filter((h) => !known.has(h));
          const have = new Set(ask.length ? await cloud.have(ask) : []);
          for (const h of ask) if (!have.has(h)) await cloud.putBlob(h, p.blobs.get(h)!);
        } catch (e) {
          if (!(e instanceof CloudFullError)) throw e;
          out.unsaved++;
          out.unsavedReason ??= e.message;
          dirty.keys.add(key);
          continue;
        }
        if (batch.length && chars + p.json.length > PUSH_CHARS) await flush();
        batch.push({ key, base: base?.rev ?? 0, json: p.json, blobs: [...p.blobs.keys()], fp: now });
        chars += p.json.length;
      }
      if (++done % 5 === 0 && prints.size > 10) progress(`クラウドに保存しています（${done}件め）`);
      if (batch.length >= PUSH_ROWS || chars > PUSH_CHARS) await flush();
    }
    await flush();
    return conflict;
  };

  for (let turn = 0; turn < 6; turn++) {
    const pulling = !st.epoch || local.canPull();
    if (pulling && (await pull()) === 'stale') {
      out.waiting = true;
      if (!local.canPull()) break;
      continue;
    }
    out.waiting = !pulling;
    const full = dirty.all;
    const keys = new Set(dirty.keys);
    dirty.all = false;
    dirty.keys.clear();
    out.unsaved = 0;
    try {
      const prints = new Map<string, string | null>();
      if (!full) for (const k of keys) prints.set(k, null);
      else for (const k of await memo.baseKeys()) prints.set(k, null);
      await local.each((k, row) => void prints.set(k, fpOf(row)), full ? undefined : keys);
      const conflict = await push(prints);
      if (!conflict) {
        if (!pulling) out.waiting = false;
        break;
      }
      out.waiting = true;
      if (!local.canPull()) break; // 編集が終わってから、受け取ってまとめ直す
    } catch (e) {
      // 途中で止まったら、次の回でもう一度送る
      if (full) dirty.all = true;
      for (const k of keys) dirty.keys.add(k);
      throw e;
    }
  }
  return out;
}

/** 受け取った画像が、途中で壊れていないか */
export async function checkBlob(hash: string, bytes: ArrayBuffer): Promise<ArrayBuffer> {
  if ((await sha256(bytes)) !== hash) throw new Error('画像が途中で壊れました。もう一度合わせます。');
  return bytes;
}
