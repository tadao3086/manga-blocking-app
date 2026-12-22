// ネームの点検（2026-12-22〜）：計算だけで気づけることの一覧と、検品のための3つの見え方
import { useMemo, useState } from 'react';
import { inspect, READING_MODES, readingOf, type Finding, type ReadingMode } from '../core/inspect';
import type { ProjectDoc } from '../core/types';
import { Sheet } from './Sheet';

export type InspectViewKind = 'lines' | 'art' | 'mini';

export function InspectSheet({
  doc,
  pageId,
  onReading,
  onSkip,
  onUnskipAll,
  onGo,
  onView,
  onClose,
}: {
  doc: ProjectDoc;
  pageId: string;
  onReading: (m: ReadingMode) => void;
  onSkip: (key: string) => void;
  onUnskipAll: () => void;
  onGo: (f: Finding) => void;
  onView: (v: InspectViewKind) => void;
  onClose: () => void;
}) {
  const [all, setAll] = useState(false);
  const found = useMemo(() => inspect(doc), [doc]);
  const skip = new Set(doc.inspectSkip ?? []);
  const live = found.filter((f) => !skip.has(f.key));
  const list = all ? live : live.filter((f) => f.pageId === pageId);
  const skipped = found.filter((f) => skip.has(f.key)).length;
  const mode = readingOf(doc);
  return (
    <Sheet title="ネームの点検" onClose={onClose}>
      <p className="hint">コマ・人物・吹き出しの位置から、コマ割りの決まりに照らして気づいたことです。計算による目安なので、わざとの演出なら「わざと」で消せます。</p>
      <h3 className="sheet-sub">読み方</h3>
      <div className="seg inspect-seg">
        {READING_MODES.map((m) => (
          <button key={m.id} className={`seg-item ${mode === m.id ? 'active' : ''}`} onClick={() => onReading(m.id)}>
            {m.name}
          </button>
        ))}
      </div>
      <div className="seg">
        <button className={`seg-item ${!all ? 'active' : ''}`} onClick={() => setAll(false)}>
          このページ
        </button>
        <button className={`seg-item ${all ? 'active' : ''}`} onClick={() => setAll(true)}>
          作品ぜんぶ（{live.length}）
        </button>
      </div>
      {list.length === 0 ? (
        <p className="inspect-empty">{all ? '作品ぜんぶで、気づいたことはありません。' : 'このページで気づいたことはありません。'}</p>
      ) : (
        <ul className="inspect-list">
          {list.map((f) => (
            <li key={f.key} className="inspect-row">
              <div className="inspect-head">
                <span className={`inspect-sev sev-${f.severity}`}>{f.severity}</span>
                <span className="inspect-where">{f.where}</span>
              </div>
              <p className="inspect-text">{f.text}</p>
              <div className="inspect-btns">
                <button className="btn btn-small" onClick={() => onGo(f)}>
                  そのコマへ
                </button>
                <button className="btn btn-small" onClick={() => onSkip(f.key)}>
                  わざと
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {skipped > 0 && (
        <p className="hint">
          「わざと」にしたもの：{skipped}件{' '}
          <button className="link-btn" onClick={onUnskipAll}>
            すべて戻す
          </button>
        </p>
      )}
      <h3 className="sheet-sub">検品の見え方</h3>
      <div className="inspect-views">
        <button className="btn" onClick={() => onView('lines')}>
          セリフだけで読む
        </button>
        <button className="btn" onClick={() => onView('art')}>
          絵だけで見る
        </button>
        <button className="btn" onClick={() => onView('mini')}>
          縮小して並べる
        </button>
      </div>
      <p className="hint">セリフだけ：話す順番と話者がわかるか。絵だけ：セリフなしで目的・気持ち・動きが伝わるか。縮小：最初に目が行く所と、スマホの大きさで読めるかを見ます。</p>
    </Sheet>
  );
}
