// クラウド保存のための、記録の形の変換（画面・通信に依らない）
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof ArrayBuffer);

/** 項目の順番によらず同じ文字になる JSON（中身が同じか比べるため） */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : stable(x))).join(',')}]`;
  if (isObj(v))
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
      .join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

/** 画像の中身から、ところどころの値だけを取る（変わったかを早く見分けるため） */
function sample(b: ArrayBuffer): string {
  const u = new Uint8Array(b);
  let h = u.length;
  const step = Math.max(1, Math.floor(u.length / 512));
  for (let i = 0; i < u.length; i += step) h = (Math.imul(h, 31) + u[i]) | 0;
  return `${u.length}:${h}`;
}
/** 記録の簡単な指紋。端末の中で「前に合わせたときから変わったか」を見るためだけに使う */
export function fpOf(row: Obj): string {
  const s = stable(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof ArrayBuffer ? sample(v) : v])));
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

export async function sha256(bytes: ArrayBuffer): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** 記録を文字にする。画像の中身（いちばん外側の項目の ArrayBuffer）は指紋に置きかえて、別に渡す */
export async function pack(row: Obj): Promise<{ json: string; blobs: Map<string, ArrayBuffer> }> {
  const blobs = new Map<string, ArrayBuffer>();
  const out: Obj = {};
  for (const [k, v] of Object.entries(row)) {
    if (!(v instanceof ArrayBuffer)) out[k] = v;
    else {
      const h = await sha256(v);
      blobs.set(h, v);
      out[k] = { $buf: h };
    }
  }
  return { json: stable(out), blobs };
}
const refOf = (v: unknown): string | null => (isObj(v) && typeof v.$buf === 'string' ? v.$buf : null);
export function refsIn(json: string): string[] {
  return [...json.matchAll(/"\$buf":"([0-9a-f]{64})"/g)].map((m) => m[1]);
}
export async function unpack(json: string, get: (hash: string) => Promise<ArrayBuffer>): Promise<Obj> {
  const row = JSON.parse(json) as Obj;
  for (const [k, v] of Object.entries(row)) {
    const h = refOf(v);
    if (h) row[k] = await get(h);
  }
  return row;
}
/** 直した日時のほかは同じ中身か */
export function sameContent(a: string, b: string): boolean {
  if (a === b) return true;
  const drop = (s: string) => stable({ ...(JSON.parse(s) as Obj), updatedAt: 0, savedAt: 0 });
  return drop(a) === drop(b);
}

export function bytesToB64(b: ArrayBuffer): string {
  const bytes = new Uint8Array(b);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64ToBytes(b64: string): ArrayBuffer {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}
