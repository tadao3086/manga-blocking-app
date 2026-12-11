// ============================================================
// ネームの書き方ガイド（コツ・注意点・見本）
// ============================================================
import { useState } from 'react';
import { GUIDE_SECTIONS, SAMPLES } from '../core/guide';
import { Icon } from './Icon';
import { navigate } from './router';

/** 文章をコピー（失敗したら知らせる） */
export async function copyText(text: string, what: string, toast: (t: string) => void) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what}をコピーしました`);
  } catch {
    toast('コピーできませんでした。文章を長押しして選んでください');
  }
}

function back() {
  const from = (history.state as { from?: string } | null)?.from;
  if (from) history.back();
  else navigate({ name: 'home' }, { replace: true });
}

export function GuideScreen({ toast }: { toast: (t: string) => void }) {
  const [zoom, setZoom] = useState<string | null>(null);
  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" aria-label="戻る" onClick={back}>
          <Icon name="back" />
        </button>
        <div className="topbar-title">
          <span className="title-text">ネームの書き方</span>
        </div>
      </header>
      <main className="scroll-area guide">
        {GUIDE_SECTIONS.map((s) => (
          <section key={s.title} className="guide-section">
            <h3>{s.title}</h3>
            {s.lines.map((l, i) =>
              l.startsWith('・') ? (
                <p key={i} className="guide-bullet">{l.slice(1)}</p>
              ) : (
                <p key={i}>{l}</p>
              ),
            )}
          </section>
        ))}

        <section className="guide-section">
          <h3>見本</h3>
          {SAMPLES.length === 0 && <p className="hint">見本は準備中です。</p>}
          {SAMPLES.map((s) => (
            <div key={s.title} className="guide-sample">
              <h4>{s.title}</h4>
              {s.note && <p>{s.note}</p>}
              <div className="guide-images">
                {s.images.map((img) => (
                  <button key={img.src} className="guide-image" onClick={() => setZoom(img.src)} aria-label={`${img.caption}を拡大`}>
                    <img src={img.src} alt={img.caption} />
                    <small>{img.caption}</small>
                  </button>
                ))}
              </div>
              <div className="text-card">
                <pre className="text-preview">{s.textName}</pre>
                <div className="text-actions">
                  <button className="btn btn-small btn-primary" onClick={() => void copyText(s.textName, '見本のテキストネーム', toast)}>コピー</button>
                </div>
              </div>
            </div>
          ))}
        </section>
      </main>
      {zoom && (
        <button className="guide-zoom" onClick={() => setZoom(null)} aria-label="閉じる">
          <img src={zoom} alt="" />
        </button>
      )}
    </div>
  );
}

/** テキストネームのひな形カード（書き出し画面・編集画面で共通） */
export function TemplateCard({ text, toast, onSave }: { text: string; toast: (t: string) => void; onSave?: () => void }) {
  return (
    <div className="text-card">
      <pre className="text-preview">{text}</pre>
      <div className="text-actions">
        <button className="btn btn-small btn-primary" onClick={() => void copyText(text, 'ひな形', toast)}>コピー</button>
        {onSave && <button className="btn btn-small" onClick={onSave}>保存</button>}
        <button className="btn btn-small" onClick={() => navigate({ name: 'guide' })}>書き方</button>
      </div>
    </div>
  );
}
