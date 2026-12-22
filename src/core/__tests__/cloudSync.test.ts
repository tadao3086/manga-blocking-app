// クラウド保存の進め方：2つの端末とサーバーを、メモリの中で動かして確かめる。架空のデータのみ
import { beforeEach, describe, expect, it } from 'vitest';
import { fpOf, pack, stable } from '../cloudData';
import { CloudFullError, syncOnce, type BaseRow, type CloudSide, type Dirty, type LocalSide, type MemoSide, type Row } from '../cloudSync';

function server() {
  const rows = new Map<string, { rev: number; json: string; deleted: boolean }>();
  const blobs = new Map<string, ArrayBuffer>();
  const s = {
    rows, blobs, epoch: 'e1', fmt: 0, full: false, failAfter: Infinity, pushes: 0,
    onChanges: null as null | (() => Promise<void>),
    side: (fmt: number): CloudSide => {
      const net = () => { if (s.failAfter-- <= 0) throw new Error('offline'); };
      return {
        async changes(since) {
          net();
          await s.onChanges?.();
          const all = [...rows].map(([key, r]) => ({ key, ...r })).filter((r) => r.rev > since).sort((a, b) => a.rev - b.rev);
          const part = all.slice(0, 3);
          return { epoch: s.epoch, fmt: s.fmt, cursor: part.at(-1)?.rev ?? since, more: all.length > 3, rows: part };
        },
        async have(h) { net(); return h.filter((x) => blobs.has(x)); },
        async putBlob(h, b) { net(); if (s.full) throw new CloudFullError('いっぱい'); blobs.set(h, b); },
        async getBlob(h) { net(); return blobs.get(h)!; },
        async push(_e, list) {
          net();
          s.pushes++;
          s.fmt = Math.max(s.fmt, fmt);
          return list.map((r) => {
            const cur = rows.get(r.key);
            if (r.deleted ? cur?.rev !== r.base : cur && cur.rev !== r.base && !cur.deleted) return { key: r.key, rev: null };
            const rev = Math.max(0, ...[...rows.values()].map((x) => x.rev)) + 1;
            rows.set(r.key, { rev, json: r.deleted ? cur!.json : r.json!, deleted: !!r.deleted });
            return { key: r.key, rev };
          });
        },
      };
    },
  };
  return s;
}
let srv: ReturnType<typeof server>;
let n = 0;
function device(name: string) {
  const data = new Map<string, Row>();
  let base = new Map<string, BaseRow>();
  let state = { cursor: 0, epoch: '' };
  const dirty: Dirty = { all: true, keys: new Set() };
  const d = {
    data, dirty, editing: false,
    set(key: string, row: Row | null) {
      if (row) data.set(key, row);
      else data.delete(key);
      dirty.keys.add(key);
    },
    async sync(fmt = 2) { return syncOnce(local, memo, srv.side(fmt), dirty, fmt, () => undefined); },
  };
  const local: LocalSide = {
    stores: ['projects', 'images'],
    hasImage: (s) => s === 'images',
    canPull: () => !d.editing,
    async read(k) { return data.get(k); },
    async each(fn, keys) { for (const [k, r] of data) if ((!keys || keys.has(k)) && !r.isSample) fn(k, r); },
    async write(ops) {
      const ok = new Set<string>();
      for (const o of ops) {
        const cur = data.get(o.key);
        if ((cur ? fpOf(cur) : null) !== o.expect) continue;
        if (o.row) data.set(o.key, o.row);
        else data.delete(o.key);
        ok.add(o.key);
      }
      return ok;
    },
    async copyOf(k, row) {
      if (!k.startsWith('projects/')) return null;
      const id = `copy${++n}`;
      return { title: `${row.name}（${name}の分）`, rows: [{ key: `projects/${id}`, row: { ...row, id, name: `${row.name}（${name}の分）` } }] };
    },
  };
  const memo: MemoSide = {
    async base(k) { return base.get(k); },
    async baseKeys() { return [...base.keys()]; },
    async setBase(rows, gone) { for (const r of rows) base.set(r.key, r); for (const k of gone) base.delete(k); },
    async clear() { base = new Map(); },
    async state() { return state; },
    async setState(s) { state = s; },
  };
  return d;
}
type Dev = ReturnType<typeof device>;
const dump = (d: Dev) => stable(Object.fromEntries([...d.data].map(([k, r]) => [k, { ...r, data: r.data ? [...new Uint8Array(r.data as ArrayBuffer)] : undefined }])));
const names = (d: Dev) => [...d.data].filter(([k]) => k.startsWith('projects/')).map(([, r]) => r.name).sort();
async function same(...ds: Dev[]) {
  for (let i = 0; i < 2; i++) for (const d of ds) await d.sync();
  for (const d of ds) expect(dump(d)).toBe(dump(ds[0]));
}
const prj = (name: string, updatedAt = 1) => ({ id: 'a', name, updatedAt, pages: { p1: { id: 'p1' } } });

describe('クラウド保存（1.41.0）', () => {
  let phone: Dev;
  let pc: Dev;
  beforeEach(async () => {
    srv = server();
    phone = device('iPhone');
    pc = device('PC');
    phone.set('projects/a', prj('架空の作品'));
    phone.set('images/i', { id: 'i', data: new Uint8Array([1, 2, 3]).buffer });
    await same(phone, pc);
  });
  it('作品も画像も、もう片方に出る。変わっていなければ送らない', async () => {
    expect(names(pc)).toEqual(['架空の作品']);
    const before = srv.pushes;
    pc.dirty.all = true;
    await pc.sync();
    expect(srv.pushes).toBe(before);
  });
  it('端末の中身が無くなっても、つなぎ直すと戻る（クラウドの作品は消えない）', async () => {
    await same(device('新しいiPhone'), pc);
    expect(names(pc)).toEqual(['架空の作品']);
  });
  it('両方で直したら、後から合わせた端末の分を別の作品として残す', async () => {
    phone.set('projects/a', prj('iPhoneで直した', 2));
    pc.set('projects/a', prj('PCで直した', 3));
    await phone.sync();
    const r = await pc.sync();
    expect(r.copies).toEqual(['PCで直した（PCの分）']);
    await same(pc, phone);
    expect(names(phone)).toEqual(['PCで直した（PCの分）', 'iPhoneで直した'].sort());
  });
  it('直した日時だけがちがうときは、別の作品を増やさない', async () => {
    phone.set('projects/a', prj('同じ', 2));
    pc.set('projects/a', prj('同じ', 3));
    await same(phone, pc);
    expect(names(pc)).toEqual(['同じ']);
  });
  it('編集している間は取り込まず、この端末の分だけ送る。終わったら取り込む', async () => {
    pc.editing = true;
    phone.set('projects/a', prj('iPhoneで直した', 2));
    await phone.sync();
    pc.set('projects/b', { ...prj('PCの新しい作品'), id: 'b' });
    await pc.sync();
    expect(names(pc)).toContain('架空の作品');
    expect(srv.rows.has('projects/b')).toBe(true);
    pc.editing = false;
    await same(pc, phone);
    expect(names(pc)).toEqual(['PCの新しい作品', 'iPhoneで直した'].sort());
  });
  it('編集中に、ほかの端末が先に直していても上書きしない', async () => {
    phone.set('projects/a', prj('iPhoneで直した', 2));
    await phone.sync();
    pc.editing = true;
    pc.set('projects/a', prj('PCで編集中', 3));
    expect((await pc.sync()).waiting).toBe(true);
    expect(JSON.parse(srv.rows.get('projects/a')!.json).name).toBe('iPhoneで直した');
    pc.editing = false;
    await same(pc, phone);
    expect(names(phone)).toEqual(['PCで編集中（PCの分）', 'iPhoneで直した'].sort());
  });
  it('取り込んでいる間に直した分も消えない', async () => {
    phone.set('projects/a', prj('iPhoneで直した', 2));
    await phone.sync();
    let once = true;
    srv.onChanges = async () => {
      if (once) pc.set('projects/a', prj('ちょうど今PCで直した', 5));
      once = false;
    };
    await pc.sync();
    srv.onChanges = null;
    await same(pc, phone);
    expect(names(pc)).toEqual(['iPhoneで直した', 'ちょうど今PCで直した（PCの分）'].sort());
  });
  it('消すと片方でも消える。片方で直していたら残す', async () => {
    phone.set('projects/a', null);
    await same(phone, pc);
    expect(names(pc)).toEqual([]);
    pc.set('projects/a', prj('作り直した'));
    await same(pc, phone);
    expect(names(phone)).toEqual(['作り直した']);
    phone.set('projects/a', null);
    pc.set('projects/a', prj('PCで直していた', 9));
    await same(phone, pc);
    expect(names(phone)).toEqual(['PCで直していた']);
  });
  it('途中で通信が切れても、次でそろう', async () => {
    for (let i = 0; i < 45; i++) phone.set(`projects/x${i}`, { ...prj(`作品${i}`), id: `x${i}` });
    for (const k of [1, 2, 3, 4]) {
      srv.failAfter = k;
      await phone.sync().catch(() => undefined);
    }
    srv.failAfter = 3;
    await pc.sync().catch(() => undefined);
    srv.failAfter = Infinity;
    await same(phone, pc);
    expect(names(pc)).toHaveLength(46);
  });
  it('置き場が作り直されても、端末から送り直す', async () => {
    const before = dump(phone);
    const old = srv;
    srv = server();
    srv.epoch = 'e2';
    expect(old).not.toBe(srv);
    await same(phone, pc);
    expect(dump(pc)).toBe(before);
    expect(srv.rows.size).toBe(2);
  });
  it('置き場がいっぱいでも、作品は保存され、画像が残っていると分かる。空けば保存される', async () => {
    srv.full = true;
    phone.set('images/j', { id: 'j', data: new Uint8Array([9]).buffer });
    phone.set('projects/a', prj('いっぱいでも保存', 4));
    const r = await phone.sync();
    expect([r.unsaved, JSON.parse(srv.rows.get('projects/a')!.json).name]).toEqual([1, 'いっぱいでも保存']);
    srv.full = false;
    await same(phone, pc);
    expect(pc.data.has('images/j')).toBe(true);
  });
  it('サンプルは送らない。合わせない作品に変わっても、クラウドからは消さない', async () => {
    phone.set('projects/s', { ...prj('サンプル'), id: 's', isSample: true });
    phone.set('projects/a', { ...prj('架空の作品'), isSample: true });
    await phone.sync();
    expect(srv.rows.has('projects/s')).toBe(false);
    expect(srv.rows.get('projects/a')!.deleted).toBe(false);
  });
  it('古い版のアプリは、新しい版の作品を取り込まない', async () => {
    await phone.sync(3);
    phone.set('projects/a', prj('新しい版で直した', 9));
    await phone.sync(3);
    await expect(pc.sync(2)).rejects.toThrow('最新');
  });
  it('画像は指紋に置きかえて送る', async () => {
    const p = await pack({ id: 'i', data: new Uint8Array([1]).buffer });
    expect(p.json).toMatch(/"\$buf":"[0-9a-f]{64}"/);
  });
});
