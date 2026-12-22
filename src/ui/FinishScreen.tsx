// ============================================================
// 完成ページの仕上げ直し（1.40.0）
//  完成ページ（ChatGPT などで描いたマンガ）のコマを範囲で囲んで消し、消えたページの上に、別に描いたコマを乗せる。
//  乗せるコマは使う所を切り取り、ページの上で自由に動かしたり大きさを変えたりできる。
//  仕上がりは、元の完成ページと同じ細かさの PNG 1枚で書き出す。
//  画像は端末の中だけ（finishDb）。外部に送らない・バックアップに入れない。
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BORDER_MAX, BORDER_MIN, borderPx, DEFAULT_BORDER, dragShape, fillRange, finishFileName, imageIdsOf, limitSize, movePiece,
  newPiece, newRangePoints, pieceShape, rangeUnder, recropPiece, scalePiece,
  type FinishImageRef, type FinishPage, type FinishPiece, type FinishRange,
} from '../core/finish';
import { bbox, pointsToSvg } from '../core/geometry';
import { newId } from '../core/ids';
import type { Vec } from '../core/types';
import { shareOrDownload } from '../export/share';
import type { ProjectStore } from '../state/projectStore';
import {
  listFinishPages, loadFinishImage, removeFinishImages, removeFinishPage, saveFinishImage, saveFinishPage,
} from '../storage/finishDb';
import { FinishCrop } from './FinishCrop';
import { Icon } from './Icon';
import { goBack, navigate } from './router';
import { ShapeHandles, shapeIdxs } from './ShapeHandles';
import { Sheet } from './Sheet';
import { UndoButtons, useHistory, useUndoKeys } from './useHistory';
import { useZoomView, ZoomControl } from './useZoomView';

// ---------- 画像の読み込み・保存 ----------

const KEEP_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** 選んだ画像を端末に保存する。大きすぎる画像だけ縮める（それ以外は元のまま、画質を落とさない） */
async function importImage(file: File): Promise<FinishImageRef> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const orig = { width: img.naturalWidth, height: img.naturalHeight };
    const size = limitSize(orig);
    let data: ArrayBuffer, type: string;
    if (size.width === orig.width && KEEP_TYPES.includes(file.type)) {
      data = await file.arrayBuffer();
      type = file.type;
    } else {
      // 大きすぎる画像・iPhone の HEIC などは、描き直して保存する
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ctx.drawImage(img, 0, 0, size.width, size.height);
      type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, 0.95));
      if (!blob) throw new Error('toBlob');
      data = await blob.arrayBuffer();
    }
    const id = newId('fim');
    await saveFinishImage({ id, data, type, ...size, savedAt: Date.now() });
    return { id, ...size };
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** 画像のIDから、表示に使うURLを作る（使わなくなったら片づける） */
function useImageUrls(ids: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const made = useRef<Record<string, string>>({});
  const key = [...new Set(ids)].sort().join(',');
  useEffect(() => {
    let alive = true;
    const want = key ? key.split(',') : [];
    void (async () => {
      for (const id of want) {
        if (made.current[id]) continue;
        const rec = await loadFinishImage(id);
        if (!alive || !rec) continue;
        made.current[id] = URL.createObjectURL(new Blob([rec.data], { type: rec.type }));
      }
      if (alive) setUrls({ ...made.current });
    })();
    return () => { alive = false; };
  }, [key]);
  useEffect(() => () => { for (const u of Object.values(made.current)) URL.revokeObjectURL(u); }, []);
  return urls;
}

// ---------- 絵（画面・見本で同じものを使う） ----------

export function FinishArt({ page, urls, uid }: { page: FinishPage; urls: Record<string, string>; uid: string }) {
  const { width, height } = page.base;
  const bw = borderPx({ width, height }, page.border);
  return (
    <>
      <rect x={0} y={0} width={width} height={height} fill="#fff" />
      {urls[page.base.id] && <image href={urls[page.base.id]} x={0} y={0} width={width} height={height} preserveAspectRatio="none" />}
      {page.ranges.map((r) => <polygon key={r.id} points={pointsToSvg(r.points)} fill="#fff" />)}
      {page.pieces.map((f) => {
        const pts = pointsToSvg(pieceShape(f));
        return (
          <g key={f.id}>
            <clipPath id={`fp${uid}${f.id}`}><polygon points={pts} /></clipPath>
            {urls[f.image.id] && (
              <image href={urls[f.image.id]} x={f.rect.x} y={f.rect.y} width={f.rect.w} height={f.rect.h} preserveAspectRatio="none" clipPath={`url(#fp${uid}${f.id})`} />
            )}
            {page.border.on && <polygon points={pts} fill="none" stroke="#111" strokeWidth={bw} strokeLinejoin="miter" />}
          </g>
        );
      })}
    </>
  );
}

/** 書き出し：元の完成ページと同じ大きさの PNG 1枚 */
async function renderPng(page: FinishPage): Promise<Blob> {
  const load = async (id: string) => {
    const rec = await loadFinishImage(id);
    if (!rec) throw new Error('image missing');
    const url = URL.createObjectURL(new Blob([rec.data], { type: rec.type }));
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return img;
  };
  const { width, height } = page.base;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(await load(page.base.id), 0, 0, width, height);
  const bw = borderPx({ width, height }, page.border);
  const path = (pts: Vec[]) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };
  for (const r of page.ranges) {
    path(r.points);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  for (const f of page.pieces) {
    const img = await load(f.image.id);
    const shape = pieceShape(f);
    ctx.save();
    path(shape);
    ctx.clip();
    ctx.drawImage(img, f.rect.x, f.rect.y, f.rect.w, f.rect.h);
    ctx.restore();
    if (page.border.on) {
      path(shape);
      ctx.lineWidth = bw;
      ctx.lineJoin = 'miter';
      ctx.strokeStyle = '#111';
      ctx.stroke();
    }
  }
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('toBlob');
  return blob;
}

// ---------- 画面 ----------

export function FinishScreen({ store, finishId, toast }: { store: ProjectStore; finishId?: string; toast: (t: string) => void }) {
  const projectId = store.current.id;
  const [pages, setPages] = useState<FinishPage[] | null>(null);
  useEffect(() => {
    let alive = true;
    listFinishPages(projectId).then((ps) => alive && setPages(ps)).catch(() => alive && setPages([]));
    return () => { alive = false; };
  }, [projectId]);
  if (!pages) return <div className="screen loading">読み込み中…</div>;
  const page = finishId ? pages.find((p) => p.id === finishId) : undefined;
  if (finishId && page) {
    return <FinishEditor initial={page} index={pages.indexOf(page)} projectName={store.current.name} toast={toast} />;
  }
  return <FinishList projectId={projectId} pages={pages} setPages={setPages} toast={toast} missing={!!finishId} />;
}

function FinishList({ projectId, pages, setPages, toast, missing }: {
  projectId: string;
  pages: FinishPage[];
  setPages: (p: FinishPage[]) => void;
  toast: (t: string) => void;
  missing: boolean;
}) {
  const urls = useImageUrls(pages.flatMap(imageIdsOf));
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<FinishPage | null>(null);
  const told = useRef(false);
  useEffect(() => {
    if (missing && !told.current) {
      told.current = true;
      toast('仕上げページが見つかりませんでした');
    }
  }, [missing, toast]);
  const add = async (file: File) => {
    setBusy(true);
    try {
      const base = await importImage(file);
      const now = Date.now();
      const p: FinishPage = { id: newId('fin'), projectId, createdAt: now, updatedAt: now, base, ranges: [], pieces: [], border: { ...DEFAULT_BORDER } };
      await saveFinishPage(p);
      setPages([...pages, p]);
      navigate({ name: 'finish', projectId, finishId: p.id });
    } catch (e) {
      console.error(e);
      toast('画像を読み込めませんでした。別の画像で試してください');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" aria-label="作品に戻る" onClick={() => goBack({ name: 'project', projectId })}>
          <Icon name="back" />
        </button>
        <div className="topbar-title">
          <span className="title-text">完成ページの仕上げ直し</span>
        </div>
      </header>
      <main className="scroll-area">
        <p className="hint">
          ChatGPT などで描いた完成ページを読み込み、差し替えたいコマを範囲で囲んで消し、消えたページの上に、別に描いたコマを乗せられます。乗せるコマは、使う所だけを切り取れます。
          仕上がりは、元と同じ細かさの画像1枚で書き出せます。
        </p>
        <p className="hint">画像はこの端末の中だけに置きます。バックアップには入らないので、仕上がりは書き出して保存してください。</p>
        <div className="finish-grid">
          {pages.map((p, i) => (
            <div key={p.id} className="finish-card">
              <button className="finish-open" onClick={() => navigate({ name: 'finish', projectId, finishId: p.id })} aria-label={`仕上げ${i + 1}を開く`}>
                <svg viewBox={`0 0 ${p.base.width} ${p.base.height}`} className="finish-thumb">
                  <FinishArt page={p} urls={urls} uid={`t${i}`} />
                </svg>
              </button>
              <div className="page-card-foot">
                <span className="finish-name">仕上げ{i + 1}（コマ{p.pieces.length}つ）</span>
                <button className="icon-btn small trash-btn" aria-label={`仕上げ${i + 1}を削除`} onClick={() => setRemoving(p)}>
                  <Icon name="trash" size={20} />
                </button>
              </div>
            </div>
          ))}
          <button className="page-card page-add finish-add" disabled={busy} onClick={() => fileRef.current?.click()}>
            <Icon name="photo" size={30} />
            <span>{busy ? '読み込み中…' : '完成ページを読み込む'}</span>
          </button>
        </div>
      </main>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void add(f);
        }}
      />
      {removing && (
        <Sheet title="仕上げページを削除" onClose={() => setRemoving(null)}>
          <p className="hint">完成ページの画像と、乗せたコマの画像をこの端末から消します。取り消しはできません（書き出した画像は消えません）。</p>
          <button
            className="btn btn-danger wide"
            onClick={async () => {
              const p = removing;
              setRemoving(null);
              await removeFinishPage(p);
              setPages(pages.filter((x) => x.id !== p.id));
              toast('仕上げページを削除しました');
            }}
          >
            <Icon name="trash" /> 削除する
          </button>
        </Sheet>
      )}
    </div>
  );
}

type Selected = { kind: 'range' | 'piece'; id: string } | null;
/** 範囲を囲んでいる途中（まだ消していないので、保存しない）。id があるときは、消した所の直し */
type Draft = { id?: string; points: Vec[] } | null;
type Gesture =
  | { mode: 'shape'; idxs: number[]; from: Vec[]; at: Vec }
  /** again は、もう選んでいるコマを押したとき（動かさずに離したら、下の消した所を選ぶ） */
  | { mode: 'move'; id: string; last: Vec; start: Vec; again: boolean }
  | { mode: 'size'; from: FinishPiece; anchor: Vec; dist: number }
  /** 何もない所を動かすと、見る場所を動かす。動かさずに離したら（タップ）tap を選ぶ */
  | { mode: 'pan'; at: Vec; start: Vec; moved: boolean; tap: Selected }
  /** 2本指：見る大きさと場所 */
  | { mode: 'pinch'; at: Vec; dist: number; k: number }
  | null;

/** 戻す・進めるで入れ替わる中身 */
type Snap = Pick<FinishPage, 'ranges' | 'pieces' | 'border'> & { draft: Draft };

const CORNERS = [0, 1, 2, 3];

function FinishEditor({ initial, index, projectName, toast }: {
  initial: FinishPage;
  index: number;
  projectName: string;
  toast: (t: string) => void;
}) {
  const [page, setPageState] = useState(initial);
  const [sel, setSel] = useState<Selected>(null);
  const [draft, setDraftState] = useState<Draft>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  /** 切り取り画面。pieceId があれば乗せたコマの切り取り直し（fresh は、画像を選び直したとき） */
  const [cropping, setCropping] = useState<{ image: FinishImageRef; pieceId?: string; fresh: boolean } | null>(null);
  const urls = useImageUrls([...imageIdsOf(page), ...(cropping ? [cropping.image.id] : [])]);
  const size = { width: page.base.width, height: page.base.height };
  const range = sel?.kind === 'range' ? page.ranges.find((r) => r.id === sel.id) : undefined;
  const piece = sel?.kind === 'piece' ? page.pieces.find((p) => p.id === sel.id) : undefined;
  const svgRef = useRef<SVGSVGElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  /** 画像を選んだあと、どのコマの差し替えか（無ければ新しく乗せる） */
  const picking = useRef<string | undefined>(undefined);
  const uid = useMemo(() => newId('u').replace(/[^a-z0-9]/gi, ''), []);

  // ---- 保存（少し待ってまとめて。画面を離れるとき・コマを消したときはすぐ） ----
  const latest = useRef(page);
  const timer = useRef<number | null>(null);
  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    try {
      await saveFinishPage(latest.current);
      return true;
    } catch (e) {
      console.error('finish save failed', e);
      return false;
    }
  }, []);
  // ---- 変更と、戻す・進める ----
  const draftNow = useRef<Draft>(null);
  /** この画面で使った画像。戻すで復活することがあるので、消すのは画面を離れるときにまとめて行う */
  const seen = useRef(new Set(imageIdsOf(initial)));
  const snap = (): Snap => ({ ranges: latest.current.ranges, pieces: latest.current.pieces, border: latest.current.border, draft: draftNow.current });
  const put = (next: FinishPage, d: Draft) => {
    draftNow.current = d;
    setDraftState(d);
    if (next === latest.current) return;
    for (const id of imageIdsOf(next)) seen.current.add(id);
    latest.current = { ...next, updatedAt: Date.now() };
    setPageState(latest.current);
    if (timer.current) clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 400);
  };
  const history = useHistory<Snap>(snap, ({ draft: d, ...v }) => {
    const c = latest.current;
    put(c.ranges === v.ranges && c.pieces === v.pieces && c.border === v.border ? c : { ...c, ...v }, d);
    setSel((x) => (d || !x || !(x.kind === 'range' ? v.ranges : v.pieces).some((o) => o.id === x.id) ? null : x));
  });
  useUndoKeys(history, !cropping);
  /** key が同じ間は、まとめて1回分として戻す */
  const setPage = (fn: (p: FinishPage) => FinishPage, key?: string, d: Draft = draftNow.current) => {
    history.record(snap(), key);
    put(fn(latest.current), d);
  };
  const setDraft = (d: Draft, key?: string) => setPage((p) => p, key, d);
  const gestureNo = useRef(0);
  const gestureKey = () => `g${gestureNo.current}`;
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      if (timer.current) void flush();
    };
  }, [flush]);
  useEffect(() => {
    const ids = seen.current;
    return () => {
      // 仕上がりに使わなかった画像を片づける（保存できたときだけ）
      const used = new Set(imageIdsOf(latest.current));
      const rest = [...ids].filter((id) => !used.has(id));
      if (rest.length) void flush().then((ok) => (ok ? removeFinishImages(rest) : undefined)).catch(() => {});
    };
  }, [flush]);
  const updatePiece = (id: string, fn: (f: FinishPiece) => FinishPiece, key?: string) =>
    setPage((p) => ({ ...p, pieces: p.pieces.map((f) => (f.id === id ? fn(f) : f)) }), key);

  // ---- 見る大きさ（2本指・％のボタン） ----
  const zoom = useZoomView(svgRef, size.width, size.height, { x: size.width * 0.03, y: size.height * 0.03 });
  const { unit, toArt: toPage } = zoom;

  // ---- 指の操作 ----
  const gesture = useRef<Gesture>(null);
  const touches = useRef(new Map<number, Vec>());
  const measureTouches = () => {
    const [a, b] = [...touches.current.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  };
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (touches.current.size >= 2) return;
    gestureNo.current++;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    if (touches.current.size === 2) {
      const m = measureTouches();
      gesture.current = { mode: 'pinch', at: toPage(m.x, m.y), dist: m.dist, k: zoom.k };
      return;
    }
    const t = e.target as Element;
    const at = toPage(e.clientX, e.clientY);
    const start = { x: e.clientX, y: e.clientY };
    if (draft) {
      const handle = t.closest('[data-shape]')?.getAttribute('data-shape');
      const idxs = handle ? shapeIdxs(handle) : t.closest('[data-draft]') ? CORNERS : null;
      gesture.current = idxs ? { mode: 'shape', idxs, from: draft.points, at } : { mode: 'pan', at, start, moved: false, tap: null };
      return;
    }
    const corner = t.closest('[data-size]')?.getAttribute('data-size');
    if (corner && piece) {
      const b = bbox(pieceShape(piece));
      const i = Number(corner);
      const anchor = { x: i === 0 || i === 3 ? b.x + b.w : b.x, y: i < 2 ? b.y + b.h : b.y };
      gesture.current = { mode: 'size', from: piece, anchor, dist: Math.hypot(at.x - anchor.x, at.y - anchor.y) || 1 };
      return;
    }
    const pid = t.closest('[data-piece]')?.getAttribute('data-piece');
    if (pid) {
      setSel({ kind: 'piece', id: pid });
      gesture.current = { mode: 'move', id: pid, last: at, start, again: piece?.id === pid };
      return;
    }
    const rid = t.closest('[data-range]')?.getAttribute('data-range');
    gesture.current = { mode: 'pan', at, start, moved: false, tap: rid ? { kind: 'range', id: rid } : null };
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!touches.current.has(e.pointerId)) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.mode === 'pinch') {
      if (touches.current.size < 2) return;
      const m = measureTouches();
      zoom.hold(g.at, m.x, m.y, g.k * (m.dist / g.dist));
      return;
    }
    if (g.mode === 'pan') {
      if (!g.moved && Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) < 6) return;
      g.moved = true;
      zoom.hold(g.at, e.clientX, e.clientY);
      return;
    }
    const pt = toPage(e.clientX, e.clientY);
    if (g.mode === 'shape') {
      const points = dragShape(size, g.from, g.idxs, pt.x - g.at.x, pt.y - g.at.y);
      if (points && draft) setDraft({ ...draft, points }, gestureKey());
    } else if (g.mode === 'size') {
      const k = Math.hypot(pt.x - g.anchor.x, pt.y - g.anchor.y) / g.dist;
      updatePiece(g.from.id, () => scalePiece(size, g.from, k, g.anchor), gestureKey());
    } else {
      if (g.again && Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) < 5) return;
      g.again = false;
      const dx = pt.x - g.last.x, dy = pt.y - g.last.y;
      g.last = pt;
      updatePiece(g.id, (f) => movePiece(size, f, dx, dy), gestureKey());
    }
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    touches.current.delete(e.pointerId);
    const g = gesture.current;
    gesture.current = null;
    if (e.type === 'pointerup' && g?.mode === 'pan' && !g.moved && !draft) setSel(g.tap);
    if (e.type === 'pointerup' && g?.mode === 'move' && g.again && piece) {
      const under = rangeUnder(page.ranges, piece);
      if (under) setSel({ kind: 'range', id: under.id });
    }
  };

  // ---- ボタン ----
  const startRange = () => {
    setSel(null);
    setDraft({ points: newRangePoints(size, zoom.center, Math.max(1, zoom.k)) });
  };
  const erase = async () => {
    if (!draft) return;
    const r: FinishRange = { id: draft.id ?? newId('rng'), points: draft.points };
    setPage((p) => ({ ...p, ranges: draft.id ? p.ranges.map((x) => (x.id === r.id ? r : x)) : [...p.ranges, r] }), undefined, null);
    setSel({ kind: 'range', id: r.id });
    const ok = await flush();
    toast(ok ? 'コマを消して保存しました。「コマを乗せる」で新しいコマを選べます（↶ で戻せます）' : '保存できませんでした。端末の空き容量を確かめてください');
  };
  const pick = (pieceId?: string) => {
    picking.current = pieceId;
    fileRef.current?.click();
  };
  const readImage = async (file: File) => {
    setBusy(true);
    try {
      setCropping({ image: await importImage(file), pieceId: picking.current, fresh: true });
    } catch (e) {
      console.error(e);
      toast('画像を読み込めませんでした。別の画像で試してください');
    } finally {
      setBusy(false);
    }
  };
  const doneCrop = (crop: Vec[]) => {
    const c = cropping;
    if (!c) return;
    setCropping(null);
    if (!c.pieceId) {
      // 乗せる場所：選んでいる消した所 → まだコマの乗っていない消した所 → ページのまん中
      const used = new Set(page.pieces.map((p) => rangeUnder(page.ranges, p)?.id));
      const to = range ?? page.ranges.filter((r) => !used.has(r.id)).at(-1);
      const f = newPiece(size, newId('pce'), c.image, crop, to);
      setPage((p) => ({ ...p, pieces: [...p.pieces, f] }));
      setSel({ kind: 'piece', id: f.id });
      toast('コマを乗せました。指で動かし、■で大きさを変えられます');
      return;
    }
    updatePiece(c.pieceId, (f) => {
      if (!c.fresh) return recropPiece(f, crop);
      const n = newPiece(size, f.id, c.image, crop);
      return { ...n, rect: newPiece(size, f.id, c.image, crop, { id: '', points: pieceShape(f) }).rect };
    });
  };
  const closeCrop = () => {
    // 新しく選んだ画像をやめたときは、乗せずに片づける
    if (cropping?.fresh) void removeFinishImages([cropping.image.id]);
    setCropping(null);
  };
  const doExport = async () => {
    setBusy(true);
    try {
      void flush();
      const blob = await renderPng(latest.current);
      const file = new File([blob], finishFileName(projectName, index), { type: 'image/png' });
      const r = await shareOrDownload([file], '仕上げページ');
      if (r !== 'cancelled') toast(r === 'shared' ? '書き出しました' : '画像を保存しました');
    } catch (e) {
      console.error(e);
      toast('書き出せませんでした。もう一度試してください');
    } finally {
      setBusy(false);
    }
  };

  let bottom: React.ReactNode;
  if (draft) {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">範囲</span>
          <span className="context-name">●で角、◆で辺を動かして、消すコマを囲む</span>
        </div>
        <div className="tool-row">
          <button className="tool-btn" onClick={() => setDraft(null)}><Icon name="close" /><span>やめる</span></button>
          <button className="tool-btn primary finish-range" onClick={() => void erase()}><Icon name="check" /><span>このコマを消す</span></button>
        </div>
      </div>
    );
  } else if (range) {
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">消した所{page.ranges.indexOf(range) + 1}</span>
          <span className="context-name">消した状態で保存されています</span>
        </div>
        <div className="tool-row finish-tools">
          <button className="tool-btn" onClick={() => setDraft({ id: range.id, points: range.points })}><Icon name="shape" /><span>範囲を直す</span></button>
          <button
            className="tool-btn"
            onClick={() => {
              setPage((p) => ({ ...p, ranges: p.ranges.filter((r) => r.id !== range.id) }));
              setSel(null);
              toast('消したコマを戻しました');
            }}
          >
            <Icon name="photo" /><span>コマを戻す</span>
          </button>
          <button className="tool-btn primary" disabled={busy} onClick={() => pick()}><Icon name="photo" /><span>コマを乗せる</span></button>
          <button className="tool-btn" onClick={() => setSel(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else if (piece) {
    const b = bbox(pieceShape(piece));
    const pct = Math.round((b.w / size.width) * 100);
    const under = rangeUnder(page.ranges, piece);
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">乗せたコマ{page.pieces.indexOf(piece) + 1}</span>
          <span className="context-name">指で動かす・■で大きさ</span>
          <button className="icon-btn small trash-btn" aria-label="乗せたコマを削除" onClick={() => {
            const { id } = piece;
            setSel(null);
            setPage((p) => ({ ...p, pieces: p.pieces.filter((f) => f.id !== id) }));
            toast('乗せたコマを削除しました（↶ で戻せます）');
          }}>
            <Icon name="trash" size={20} />
          </button>
        </div>
        <label className="align-size">
          <span>大きさ</span>
          <input
            type="range" aria-label="乗せたコマの大きさ" aria-valuetext={`ページの幅の${pct}%`}
            min={3} max={150} step={0.5} value={Math.min(150, (b.w / size.width) * 100)}
            onChange={(e) => {
              const to = (Number(e.target.value) / 100) * size.width;
              updatePiece(piece.id, (f) => scalePiece(size, f, to / bbox(pieceShape(f)).w), 'size');
            }}
            onPointerDown={history.cut} onKeyDown={history.cut}
          />
          <span>{pct}%</span>
        </label>
        <div className="tool-row finish-tools">
          <button className="tool-btn" onClick={() => setCropping({ image: piece.image, pieceId: piece.id, fresh: false })}><Icon name="crop" /><span>切り取り</span></button>
          <button className="tool-btn" disabled={!under} onClick={() => under && updatePiece(piece.id, (f) => fillRange(f, under))}><Icon name="fit" /><span>ぴったり</span></button>
          <button className="tool-btn" disabled={busy} onClick={() => pick(piece.id)}><Icon name="photo" /><span>画像を変更</span></button>
          <button className="tool-btn primary" onClick={() => setSel(null)}><Icon name="check" /><span>完了</span></button>
        </div>
      </div>
    );
  } else {
    const started = page.ranges.length > 0 || page.pieces.length > 0;
    bottom = (
      <div className="context-bar">
        <div className="context-title">
          <span className="context-kind">仕上げ</span>
          <span className="context-name">{started ? 'コマや消した所をタップして直す' : '差し替えたいコマの範囲を指定する'}</span>
        </div>
        <div className="tool-row finish-tools">
          <button className={`tool-btn finish-range ${started ? '' : 'primary'}`} onClick={startRange}><Icon name="shape" /><span>範囲を指定する</span></button>
          <button className="tool-btn" disabled={busy} onClick={() => pick()}><Icon name="photo" /><span>コマを乗せる</span></button>
          <button className="tool-btn" onClick={() => setSheet(true)}><Icon name="panel" /><span>枠線</span></button>
          <button className={`tool-btn ${started ? 'primary' : ''}`} disabled={busy} onClick={doExport}><Icon name="download" /><span>書き出し</span></button>
        </div>
      </div>
    );
  }

  // 直している間は、その消した所をいったん見えるようにする（元のコマに合わせられるように）
  const shown = draft?.id ? { ...page, ranges: page.ranges.filter((r) => r.id !== draft.id) } : page;
  const hs = 14 * unit;
  return (
    <div className="screen editor">
      <header className="topbar finish-topbar">
        <button className="icon-btn" aria-label="一覧に戻る" onClick={() => void flush().then(() => goBack({ name: 'finish', projectId: page.projectId }))}>
          <Icon name="back" />
        </button>
        <div className="topbar-title">
          <span className="title-text">仕上げ{index + 1}</span>
        </div>
        <UndoButtons history={history} />
        <ZoomControl zoom={zoom} />
      </header>
      <div className="canvas-wrap">
        <svg
          ref={svgRef}
          className="canvas-svg finish-svg"
          width="100%"
          height="100%"
          viewBox={zoom.viewBox}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <FinishArt page={shown} urls={urls} uid={uid} />
          {/* 編集用の表示（書き出しには入らない） */}
          {!draft && page.ranges.map((r) => (
            <polygon
              key={r.id} data-range={r.id} points={pointsToSvg(r.points)} pointerEvents="all"
              fill={r.id === range?.id ? 'rgba(20,144,127,0.12)' : 'transparent'} stroke={r.id === range?.id ? '#14907f' : '#9fc9c1'}
              strokeWidth={2} strokeDasharray="8 6" vectorEffect="non-scaling-stroke"
            />
          ))}
          {!draft && page.pieces.map((f) => (
            <polygon
              key={f.id} data-piece={f.id} points={pointsToSvg(pieceShape(f))} pointerEvents="all" fill="transparent"
              stroke={f.id === piece?.id ? '#14907f' : 'none'} strokeWidth={3} vectorEffect="non-scaling-stroke"
            />
          ))}
          {!draft && piece && CORNERS.map((i) => {
            const b = bbox(pieceShape(piece));
            const x = i === 0 || i === 3 ? b.x : b.x + b.w, y = i < 2 ? b.y : b.y + b.h;
            return (
              <g key={i} data-size={i}>
                <circle cx={x} cy={y} r={22 * unit} fill="transparent" pointerEvents="all" />
                <rect x={x - hs / 2} y={y - hs / 2} width={hs} height={hs} fill="#fff" stroke="#14907f" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
          {draft && (
            <>
              <polygon data-draft points={pointsToSvg(draft.points)} fill="rgba(20,144,127,0.2)" stroke="#14907f" strokeWidth={3} vectorEffect="non-scaling-stroke" pointerEvents="all" />
              <ShapeHandles points={draft.points} unit={unit} />
            </>
          )}
        </svg>
      </div>
      <footer className="bottombar">{bottom}</footer>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void readImage(f);
        }}
      />
      {cropping && (
        <FinishCrop
          key={cropping.image.id}
          image={cropping.image}
          url={urls[cropping.image.id]}
          initial={cropping.fresh ? undefined : page.pieces.find((f) => f.id === cropping.pieceId)?.crop}
          onDone={doneCrop}
          onClose={closeCrop}
        />
      )}
      {sheet && (
        <Sheet title="枠線" onClose={() => setSheet(false)} clear>
          <p className="hint">乗せたコマのふちに黒い線を引きます。</p>
          <label className="menu-item switch-row">
            <Icon name="shape" /> 枠線を引く
            <input type="checkbox" checked={page.border.on} onChange={(e) => { const on = e.target.checked; setPage((p) => ({ ...p, border: { ...p.border, on } })); }} />
          </label>
          <label className="align-size">
            <span>太さ</span>
            <input
              type="range" aria-label="枠線の太さ" disabled={!page.border.on}
              min={BORDER_MIN * 1000} max={BORDER_MAX * 1000} step={0.5} value={page.border.width * 1000}
              onChange={(e) => { const width = Number(e.target.value) / 1000; setPage((p) => ({ ...p, border: { ...p.border, width } }), 'border'); }}
              onPointerDown={history.cut} onKeyDown={history.cut}
            />
            <span>{Math.round(borderPx(size, page.border))}px</span>
          </label>
        </Sheet>
      )}
    </div>
  );
}
