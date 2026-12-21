// ============================================================
// 編集画面だけに出す補助表示（書き出しPNGには含めない）
//  ・吹き出しの話者バッジ
//  ・吹き出しのセリフ（薄い縦書き。どこに何を入れたか見るためだけ。画像ネームのPNGには描かない）
//  ・人物のキャラIDバッジ
// ============================================================
import type { Character, Page, ProjectDoc } from '../core/types';
import { cropOf, figureCorners, figureGeometry, figureToPage, figJoints } from '../core/figureModel';
import { partTop } from '../core/partModel';
import { cameraName } from '../core/ops';
import type { Bubble } from '../core/types';

/** 縦書きで向きが変わる記号（横書き用の字形を縦用に置き換える） */
const VERTICAL_GLYPH: Record<string, string> = {
  'ー': '丨', '―': '丨', '-': '丨', '－': '丨', '~': '≀', '〜': '≀', '～': '≀',
  '…': '︙', '‥': '︰', '、': '︑', '。': '︒', '，': '︐', '．': '︒',
  '「': '﹁', '」': '﹂', '『': '﹃', '』': '﹄', '（': '︵', '）': '︶', '(': '︵', ')': '︶',
  '！': '！', '？': '？',
};

/** セリフを縦の列に分ける（改行は列の区切り。長い行は列を折り返す） */
export function dialogueColumns(text: string, perCol: number): string[][] {
  const cols: string[][] = [];
  for (const line of text.split('\n')) {
    const chars = Array.from(line).map((ch) => VERTICAL_GLYPH[ch] ?? ch);
    if (!chars.length) {
      cols.push([]);
      continue;
    }
    for (let i = 0; i < chars.length; i += perCol) cols.push(chars.slice(i, i + perCol));
  }
  return cols;
}

/** 吹き出しの内側に収まる最大の文字の大きさで、縦書きの配置を決める */
function DialoguePreview({ b }: { b: Bubble }) {
  const text = b.dialogue;
  if (!text) return null;
  // 楕円の線に文字がかからないよう、外枠の 6 割ほど（楕円の内側に余裕をもって入る四角）を文字の場所にする
  const iw = b.w * 0.6, ih = b.h * 0.62;
  let fs = Math.min(iw, ih) * 0.5;
  let cols: string[][] = [];
  for (; fs > 4; fs *= 0.9) {
    const per = Math.max(1, Math.floor(ih / (fs * 1.05)));
    cols = dialogueColumns(text, per);
    if (cols.length * fs * 1.25 <= iw) break;
  }
  const colW = fs * 1.25;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const right = cx + (cols.length * colW) / 2 - colW / 2;
  const longest = Math.max(1, ...cols.map((c) => c.length));
  const top = cy - (longest * fs * 1.05) / 2;
  return (
    <g pointerEvents="none" opacity={0.55}>
      {cols.map((col, ci) =>
        col.map((ch, ri) => (
          <text
            key={`${ci}-${ri}`}
            x={right - ci * colW}
            y={top + ri * fs * 1.05 + fs * 0.88}
            fontSize={fs}
            fill="#14907f"
            textAnchor="middle"
            fontFamily="'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif"
          >
            {ch}
          </text>
        )),
      )}
    </g>
  );
}

function Badge({ x, y, label, size, muted }: { x: number; y: number; label: string; size: number; muted?: boolean }) {
  const w = Math.max(size * 1.3, label.length * size * 0.7 + size * 0.6);
  return (
    <g pointerEvents="none">
      <rect x={x - w / 2} y={y - size * 0.65} width={w} height={size * 1.3} rx={size * 0.65} fill={muted ? '#9aa6a2' : '#14907f'} />
      <text x={x} y={y + size * 0.36} fontSize={size} fontWeight={700} fill="#fff" textAnchor="middle" fontFamily="-apple-system,sans-serif">
        {label}
      </text>
    </g>
  );
}

export function EditAnnotations({ doc, page, scale }: { doc: ProjectDoc; page: Page; scale: number }) {
  const chars = new Map<string, Character>(doc.characters.map((c) => [c.id, c]));
  const size = 13 / scale; // 画面上で一定の大きさ
  return (
    <g>
      {/* コマのカメラ指定の印（左上） */}
      {page.panelIds.map((pid) => {
        const p = doc.panels[pid];
        const name = cameraName(p?.camera);
        if (!p || !name) return null;
        const tl = p.points.reduce((a, v) => (v.x + v.y < a.x + a.y ? v : a), p.points[0]);
        const label = `カメラ：${name}`;
        const w = label.length * size * 1.02 + size * 1.2;
        return (
          <g key={`cam-${pid}`} pointerEvents="none">
            <rect x={tl.x + size * 0.5} y={tl.y + size * 0.5} width={w} height={size * 1.6} rx={size * 0.8} fill="#3b5bdb" opacity={0.9} />
            <text x={tl.x + size * 0.5 + w / 2} y={tl.y + size * 1.78} fontSize={size} fontWeight={700} fill="#fff" textAnchor="middle" fontFamily="-apple-system,sans-serif">
              {label}
            </text>
          </g>
        );
      })}
      {page.layerOrder.map((id) => {
        const b = doc.bubbles[id];
        if (b && b.shape === 'sfx') {
          // 擬音の置き場所：言葉を横書きで薄く（画像ネームには描かない）
          const word = b.dialogue?.trim() || '擬音';
          const fs = Math.max(8, Math.min(b.h * 0.55, (b.w * 0.9) / Math.max(1, Array.from(word).length)));
          return (
            <g key={id} pointerEvents="none">
              <text x={b.x + b.w / 2} y={b.y + b.h / 2 + fs * 0.35} fontSize={fs} fontWeight={800} fill="#c0306a" opacity={0.75} textAnchor="middle" fontFamily="-apple-system,sans-serif"
                transform={b.sfxStyle === 'slant' ? `rotate(-10 ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined}>
                {word}
              </text>
              <Badge x={b.x + b.w - size * 0.4} y={b.y + size * 0.4} label="音" size={size} muted={false} />
            </g>
          );
        }
        if (b) {
          const sp = b.speakerId ? chars.get(b.speakerId) : null;
          const label = sp ? sp.label : b.narration ? 'ナ' : '?';
          return (
            <g key={id}>
              <DialoguePreview b={b} />
              <Badge x={b.x + b.w - size * 0.4} y={b.y + size * 0.4} label={label} size={size} muted={!sp && !b.narration} />
            </g>
          );
        }
        const f = doc.figures[id];
        if (f) {
          const c = f.characterId ? chars.get(f.characterId) : null;
          // 頭の上にキャラIDを出す
          // 頭の上にキャラIDを出す（下半身だけのときは見えている部分の上）
          if (cropOf(f).top !== null) {
            const cs = figureCorners(f);
            const top = cs.reduce((a, p) => (p.y < a.y ? p : a), cs[0]);
            return <Badge key={id} x={(cs[0].x + cs[1].x) / 2} y={top.y - size * 0.9} label={c ? c.label : '?'} size={size} muted={!c} />;
          }
          const head = figureToPage(f, figureGeometry(f.view, figJoints(f)).head);
          return <Badge key={id} x={head.x} y={head.y - figureGeometry(f.view, figJoints(f)).headR * f.scale - size * 1.1} label={c ? c.label : '?'} size={size} muted={!c} />;
        }
        const pt = doc.parts[id];
        if (pt) {
          const c = pt.characterId ? chars.get(pt.characterId) : null;
          const top = partTop(pt);
          return <Badge key={id} x={top.x} y={top.y - size * 0.9} label={c ? c.label : '?'} size={size} muted={!c} />;
        }
        return null;
      })}
    </g>
  );
}
