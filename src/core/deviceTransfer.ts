// ほかの端末との送り・受け取り（iPhone ⇄ Mac）。
// ・MANGA MASTER BASE とつないだ人だけが使える。作品は「本人の MANGA MASTER BASE の受け渡し箱」（一時置き場）を通して運ぶ
//   （つなぎ先は貼った連携コードの住所だけ。ほかの所には送らない）
// ・箱の1件は約1.8MBまでなので、作品ファイルを文字（base64）にして「かけら」に分けて入れ、受け取る側で1つに戻す
// ・受け取ったら箱から消す。受け取らなくても7日で自動で消える
import { newId } from './ids';
import { MmbLinkError, type MmbLink, type MmbOrigin } from './mmbLink';

export const DEVICE_KIND = 'blocking-project';
/** 1かけらの文字数（base64） */
export const PART_CHARS = 1_500_000;

// ---------------- この端末の目印 ----------------
const DEVICE_KEY = 'mnt-device';
export interface DeviceInfo {
  id: string;
  name: string;
}
export function guessDeviceName(ua: string, touch: number): string {
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'iPad';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  return 'ほかの端末';
}
/** この端末の目印（この端末の localStorage にだけ置く。作品のバックアップには入れない） */
export function thisDevice(): DeviceInfo {
  const name = typeof navigator === 'undefined' ? 'ほかの端末' : guessDeviceName(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  try {
    const saved = JSON.parse(localStorage.getItem(DEVICE_KEY) ?? 'null') as { id?: string } | null;
    if (saved?.id && /^[\w-]{6,80}$/.test(saved.id)) return { id: saved.id, name };
    const id = newId('dev');
    localStorage.setItem(DEVICE_KEY, JSON.stringify({ id }));
    return { id, name };
  } catch {
    return { id: 'dev_unknown', name };
  }
}

// ---------------- 文字にする・かけらに分ける ----------------
export function textToB64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64ToText(b64: string): string {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
export function splitParts(text: string, size = PART_CHARS): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out.length ? out : [''];
}

/** 送る中身：作品ファイル（バックアップと同じ形）＋ MANGA MASTER BASE のどの話のものか（送り返すときに使う） */
export interface DevicePayload {
  app: 'manga-name-tool';
  kind: typeof DEVICE_KIND;
  project: unknown;
  origin?: MmbOrigin;
}

// ---------------- 箱の中身 ----------------
export interface DeviceItem {
  id: string;
  title: string;
  meta: { kind: string; projectName?: string; batch?: string; part?: number; parts?: number; device?: string; deviceName?: string };
  size: number;
  createdAt: string;
}
export interface DeviceGroup {
  batch: string;
  ids: string[]; // かけらの順
  name: string;
  deviceName: string;
  mine: boolean; // この端末が送ったもの
  complete: boolean; // かけらがそろっているか
  size: number;
  createdAt: string;
}
export function groupDeviceItems(items: DeviceItem[], myDevice: string): DeviceGroup[] {
  const map = new Map<string, DeviceItem[]>();
  for (const it of items) {
    if (it.meta.kind !== DEVICE_KIND || !it.meta.batch) continue;
    map.set(it.meta.batch, [...(map.get(it.meta.batch) ?? []), it]);
  }
  return [...map.entries()].map(([batch, list]) => {
    const sorted = [...list].sort((a, b) => (a.meta.part ?? 0) - (b.meta.part ?? 0));
    const parts = sorted[0].meta.parts ?? 1;
    const nums = new Set(sorted.map((x) => x.meta.part));
    return {
      batch,
      ids: sorted.map((x) => x.id),
      name: sorted[0].meta.projectName ?? sorted[0].title,
      deviceName: sorted[0].meta.deviceName ?? 'ほかの端末',
      mine: sorted[0].meta.device === myDevice,
      complete: Array.from({ length: parts }, (_, i) => i + 1).every((n) => nums.has(n)),
      size: sorted.reduce((a, x) => a + x.size, 0),
      createdAt: sorted[sorted.length - 1].createdAt,
    };
  });
}

// ---------------- サーバーとのやり取り（本人の MANGA MASTER BASE だけ） ----------------
async function call<T>(l: MmbLink, path: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${l.base}${path}`, { ...init, headers: { Authorization: `Bearer ${l.code}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) }, credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new MmbLinkError('MANGA MASTER BASE につながりませんでした（電波を確かめてください）。');
  }
  const body = (await r.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (r.status === 404 && (!body?.error || body.error === 'not found')) throw new MmbLinkError('MANGA MASTER BASE が古い版です。MANGA MASTER BASE を開き直して新しい版にしてから試してください。', 404);
  if (!r.ok || !body || body.ok === false) throw new MmbLinkError(body?.error ?? `うまくいきませんでした（${r.status}）。`, r.status);
  return body;
}

export const deviceList = (l: MmbLink) => call<{ items: DeviceItem[] }>(l, '/link/v1/device/items').then((r) => r.items ?? []);
const deviceGet = (l: MmbLink, id: string) => call<{ item: { body: string } }>(l, `/link/v1/device/items/${encodeURIComponent(id)}`).then((r) => r.item.body);
export const deviceDone = (l: MmbLink, id: string) => call(l, `/link/v1/device/items/${encodeURIComponent(id)}/done`, { method: 'POST' });

/** 作品を送る（途中で失敗したら、入れたかけらを消す） */
export async function sendProject(l: MmbLink, payload: DevicePayload, name: string, onProgress?: (done: number, total: number) => void): Promise<{ parts: number; chars: number }> {
  const text = textToB64(JSON.stringify(payload));
  const parts = splitParts(text);
  const me = thisDevice();
  const batch = newId('snd');
  const sent: string[] = [];
  try {
    for (let i = 0; i < parts.length; i++) {
      onProgress?.(i, parts.length);
      const meta = { kind: DEVICE_KIND, projectName: name, batch, part: i + 1, parts: parts.length, device: me.id, deviceName: me.name };
      const r = await call<{ id: string }>(l, '/link/v1/device/items', { method: 'POST', body: JSON.stringify({ title: name || '作品', meta, body: parts[i] }) });
      sent.push(r.id);
    }
    onProgress?.(parts.length, parts.length);
  } catch (e) {
    for (const id of sent) await deviceDone(l, id).catch(() => undefined);
    throw e;
  }
  return { parts: parts.length, chars: text.length };
}

/** 届いた作品を読む（まだ保存しない） */
export async function fetchPayload(l: MmbLink, g: DeviceGroup): Promise<DevicePayload> {
  let text = '';
  for (const id of g.ids) text += await deviceGet(l, id);
  return parsePayload(text);
}
export function parsePayload(text: string): DevicePayload {
  let p: DevicePayload;
  try {
    p = JSON.parse(b64ToText(text)) as DevicePayload;
  } catch {
    throw new Error('届いた作品が壊れていて読めませんでした。送った端末から、もう一度送ってください。');
  }
  if (!p || p.app !== 'manga-name-tool' || p.kind !== DEVICE_KIND || !p.project) throw new Error('届いたものが MANGA BLOCKING の作品の形になっていません。');
  return p;
}
