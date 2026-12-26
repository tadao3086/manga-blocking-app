// 検品の見え方（2026-12-22〜）：セリフだけで読む・絵だけで見る・縮小して並べる
import { useState } from 'react';
import { bubblesInReadingOrder, READING_MODES, spreads, type ReadingMode } from '../core/kenpin';
import { panelLabels, readingOrder } from '../core/labels';
import { isSfx, speakerLabel } from '../core/ops';
import { isGappy, pageNo } from '../core/pageNo';
import type { ProjectDoc } from '../core/types';
import { PageThumb } from '../render/PageArt';
import { Icon } from './Icon';
import type { KenpinViewKind } from './KenpinSheet';

const TITLE: Record<KenpinViewKind, string> = { lines: 'セリフだけで読む', art: '絵だけで見る', mini: '縮小して並べる' };

export function KenpinView({ doc, pageId, kind, onClose }: { doc: ProjectDoc; pageId: string; kind: KenpinViewKind; onClose: () => void }) {
  return (
    <div className="kenpin-view" role="dialog" aria-label={TITLE[kind]}>
      <div className="kenpin-view-head">
        <h2>{TITLE[kind]}</h2>
        <button className="icon-btn" onClick={onClose} aria-label="閉じる">
          <Icon name="close" />
        </button>
      </div>
      <div className="kenpin-view-body">{kind === 'lines' ? <Lines doc={doc} /> : kind === 'art' ? <Art doc={doc} pageId={pageId} /> : <Mini doc={doc} />}</div>
    </div>
  );
}

/** 絵を隠して、セリフの順番・話者・言葉の重なりを確かめる */
function Lines({ doc }: { doc: ProjectDoc }) {
  return (
    <>
      <p className="hint">読む順（コマは右上から、吹き出しは右から左・上から下）に並べました。話す順番と、だれの声かがわかるか、同じ言葉が重なっていないかを見ます。</p>
      {doc.pageOrder.map((pid) => {
        const page = doc.pages[pid];
        if (!page) return null;
        const panels = page.panelIds.map((id) => doc.panels[id]).filter(Boolean);
        const labels = panelLabels(panels);
        return (
          <section key={pid} className="lines-page">
            <h3>P{pageNo(doc, pid)}</h3>
            {readingOrder(panels).map((id) => {
              const bubs = bubblesInReadingOrder(doc, id);
              return (
                <div key={id} className="lines-panel">
                  <div className="lines-label">{labels.get(id) ?? 'コマ'}</div>
                  {bubs.length === 0 ? (
                    <div className="lines-none">（セリフなし）</div>
                  ) : (
                    bubs.map((b) => {
                      const sp = speakerLabel(doc, b);
                      const name = sp.kind === 'char' ? doc.characters.find((c) => c.id === b.speakerId)?.name || sp.text : sp.text;
                      const text = (b.dialogue ?? '').trim();
                      return (
                        <div key={b.id} className="lines-line">
                          <span className="lines-who">{isSfx(b) ? '擬音' : name}</span>
                          <span className={text ? '' : 'lines-none'}>{text ? (isSfx(b) ? text : `「${text}」`) : '（セリフ未入力）'}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </>
  );
}

/** セリフを隠して、人物の目的・気持ちの変化・動きのつながりを読む */
function Art({ doc, pageId }: { doc: ProjectDoc; pageId: string }) {
  const [pid, setPid] = useState(pageId);
  const idx = doc.pageOrder.indexOf(pid);
  const page = doc.pages[pid];
  return (
    <>
      <p className="hint">吹き出しを消して見ています。セリフがなくても、だれが何をしたいか・気持ちがどう変わったか・動きがつながっているかが伝わるかを見ます。</p>
      <div className="art-nav">
        <button className="btn btn-small" disabled={idx <= 0} onClick={() => setPid(doc.pageOrder[idx - 1])}>
          前のページ
        </button>
        <span>
          P{pageNo(doc, pid)}{isGappy(doc) ? `（${idx + 1}/${doc.pageOrder.length}枚目）` : `/${doc.pageOrder.length}`}
        </span>
        <button className="btn btn-small" disabled={idx >= doc.pageOrder.length - 1} onClick={() => setPid(doc.pageOrder[idx + 1])}>
          次のページ
        </button>
      </div>
      {page && <PageThumb doc={doc} page={page} className="art-page" noBubbles />}
    </>
  );
}

/** 縮小して並べ、最初に目が行く所・見せ場の位置・段の形のくり返しを見る */
function Mini({ doc }: { doc: ProjectDoc }) {
  const [phone, setPhone] = useState(false);
  const [mode, setMode] = useState<ReadingMode>('sns');
  const no = (id: string | null) => (id ? pageNo(doc, id) : 0);
  const thumb = (id: string | null) =>
    id && doc.pages[id] ? (
      <figure className="mini-page">
        <PageThumb doc={doc} page={doc.pages[id]} />
        <figcaption>P{no(id)}</figcaption>
      </figure>
    ) : (
      <div className="mini-page mini-blank" />
    );
  return (
    <>
      <p className="hint">
        {mode === 'sns' ? '1枚ずつ載せる順に並べました。' : '見開きの組で、右ページを右に並べました。'}
        最初に目が行く所と、最後に目が残る所、見せ場の位置や段の形が同じくり返しになっていないかを見ます。
      </p>
      <div className="seg kenpin-seg">
        {READING_MODES.map((m) => (
          <button key={m.id} className={`seg-item ${!phone && mode === m.id ? 'active' : ''}`} onClick={() => {
              setMode(m.id);
              setPhone(false);
            }}>
            {m.name}
          </button>
        ))}
        <button className={`seg-item ${phone ? 'active' : ''}`} onClick={() => setPhone(true)}>
          スマホで見る大きさ
        </button>
      </div>
      {phone ? (
        <div className="mini-phone">
          {doc.pageOrder.map((id) => (
            <div key={id}>{thumb(id)}</div>
          ))}
        </div>
      ) : mode === 'sns' ? (
        <div className="mini-grid">
          {doc.pageOrder.map((id) => (
            <div key={id}>{thumb(id)}</div>
          ))}
        </div>
      ) : (
        <div className="mini-spreads">
          {spreads(doc, mode).map((s, i) => (
            <div key={i} className="mini-spread">
              {thumb(s.left)}
              {thumb(s.right)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
