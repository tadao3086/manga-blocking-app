// ============================================================
// 吹き出しの置き方（1.36.0）。吹き出しの「その他」の中に出す。
//  コマをまたぐ／枠からはみ出す／画面外の声／つなげる（連結）
// ============================================================
import { speakerLabel } from '../core/ops';
import type { Bubble, ProjectDoc } from '../core/types';
import { canLink } from '../render/BubbleShape';

export function BubblePlace({
  doc,
  b,
  labels,
  onBridge,
  onOverflow,
  onOffscreen,
  onLink,
}: {
  doc: ProjectDoc;
  b: Bubble;
  labels: Map<string, string>;
  onBridge: () => void;
  onOverflow: (on: boolean) => void;
  onOffscreen: (on: boolean) => void;
  onLink: (to: string | null) => void;
}) {
  const others = Object.values(doc.bubbles).filter(
    (o) => o.id !== b.id && o.pageId === b.pageId && canLink(o) && (!o.linkTo || o.linkTo === b.id),
  );
  const nameOf = (o: Bubble) => {
    const s = speakerLabel(doc, o);
    const who = s.kind === 'unset' ? '話者未設定' : s.text;
    const line = o.dialogue?.trim().split(/\n/)[0] ?? '';
    return `${o.panelId ? labels.get(o.panelId) ?? 'コマ' : 'コマの外'}・${who}${line ? `「${line.slice(0, 8)}${line.length > 8 ? '…' : ''}」` : ''}`;
  };
  return (
    <>
      <h3 className="sheet-sub">吹き出しの置き方</h3>
      <div className="menu-list">
        <button className={`menu-item ${!b.panelId && b.panelFixed ? 'current' : ''}`} data-tour="bubble-bridge" onClick={onBridge}>
          コマをまたぐ（2つのコマの間に置く。どちらの枠でも切られない）{!b.panelId && b.panelFixed ? '：今これ' : ''}
        </button>
        <label className="menu-item switch-row">
          枠からはみ出す（この吹き出しだけ枠の外へ出せる）
          <input type="checkbox" checked={!!b.overflow} onChange={(e) => onOverflow(e.target.checked)} />
        </label>
        <label className="menu-item switch-row">
          画面外の声（しっぽをコマの枠の外へ向ける）
          <input type="checkbox" data-tour="bubble-offscreen" checked={!!b.offscreen} onChange={(e) => onOffscreen(e.target.checked)} />
        </label>
      </div>
      {canLink(b) && (
        <>
          <h3 className="sheet-sub">つなげる（同じ人の続けたセリフを、2つの吹き出しで）</h3>
          <div className="chip-list">
            {others.map((o) => (
              <button key={o.id} className={`chip ${b.linkTo === o.id || o.linkTo === b.id ? 'active' : ''}`} onClick={() => onLink(o.id)}>
                {nameOf(o)}
              </button>
            ))}
            {(b.linkTo || others.some((o) => o.linkTo === b.id)) && (
              <button className="chip ghost" onClick={() => onLink(null)}>
                つなぎを外す
              </button>
            )}
          </div>
          {others.length === 0 && <p className="hint">同じページに、つなげられる吹き出しがありません（点線・フラッシュはつなげません）。</p>}
        </>
      )}
    </>
  );
}
