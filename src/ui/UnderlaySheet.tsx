// 下敷きの設定：並んだ中から1枚を選んで、濃さ・位置合わせ・切り取り・隠す・差し替え・消す
import { useEffect, useRef } from 'react';
import { cropViewBox, UNDERLAY_MAX, UNDERLAY_MIN_OPACITY } from '../core/underlay';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import type { Underlay } from './useUnderlay';

export function UnderlaySheet({ list, current, busy, onSelect, onAdd, onHideAll, onChange, onAlign, onCrop, onReplace, onRemove, onClose }: {
  list: Underlay[];
  current: Underlay;
  busy: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onHideAll: (hidden: boolean) => void;
  onChange: (p: { opacity?: number; hidden?: boolean }) => void;
  onAlign: () => void;
  onCrop: () => void;
  onReplace: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  // 選んでいる絵が、並びの外に隠れないようにする
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current, on = el?.querySelector<HTMLElement>('.underlay-thumb.on');
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - 72) / 2 + 32;
  }, [current.id, list.length]);
  const pct = Math.round(current.opacity * 100);
  const many = list.length > 1;
  const name = many ? `${list.indexOf(current) + 1}枚目` : '';
  const allHidden = list.every((u) => u.hidden);
  const full = list.length >= UNDERLAY_MAX;
  return (
    <Sheet title={many ? `下敷き（${list.length}枚）` : '下敷き'} onClose={onClose} clear>
      <div className="underlay-strip" ref={strip}>
        {list.map((u, i) => (
          <button
            key={u.id} className={`underlay-thumb ${u === current ? 'on' : ''}`} aria-pressed={u === current}
            aria-label={`${i + 1}枚目の下敷き${u.hidden ? '（隠しています）' : ''}`} onClick={() => onSelect(u.id)}
          >
            <span className="underlay-pic">
              <svg viewBox={cropViewBox(u)} preserveAspectRatio="xMidYMid meet" opacity={u.hidden ? 0.25 : 1} aria-hidden="true">
                <image href={u.url} width={u.width} height={u.height} preserveAspectRatio="none" />
              </svg>
            </span>
            <small>{i + 1}{u.hidden ? '（隠）' : ''}</small>
          </button>
        ))}
        <button className="underlay-thumb add" disabled={full || busy} aria-label="下敷きを足す" onClick={onAdd}>
          <span className="underlay-pic"><Icon name="plus" size={22} /></span>
          <small>足す</small>
        </button>
      </div>
      {full && <p className="hint">1ページに置けるのは{UNDERLAY_MAX}枚までです。</p>}
      <div className="gutter-row">
        <div className="gutter-head"><span>{many ? `${name}の濃さ` : '濃さ'}</span><span>{pct}%</span></div>
        <input
          type="range" aria-label="下敷きの濃さ" min={UNDERLAY_MIN_OPACITY * 100} max={100} step={5} value={pct}
          onChange={(e) => onChange({ opacity: Number(e.target.value) / 100, hidden: false })}
        />
      </div>
      <div className="underlay-actions">
        <button className="btn" onClick={onAlign}>位置を合わせる</button>
        <button className="btn" onClick={onCrop}>切り取る</button>
        <button className={`btn ${current.hidden ? 'btn-on' : ''}`} onClick={() => onChange({ hidden: !current.hidden })}>
          {current.hidden ? 'もう一度表示する' : '一時的に隠す'}
        </button>
        <button className="btn" disabled={busy} onClick={onReplace}>画像を替える</button>
        {many && <button className={`btn ${allHidden ? 'btn-on' : ''}`} onClick={() => onHideAll(!allHidden)}>{allHidden ? '全部表示する' : '全部隠す'}</button>}
        <button className={`btn underlay-remove ${many ? '' : 'wide'}`} onClick={onRemove}><Icon name="trash" size={18} />{many ? `${name}を消す` : '下敷きを消す'}</button>
      </div>
      <p className="hint">下敷きは作業用です。書き出すPNGとバックアップには入りません（この端末の中だけに保存）。</p>
    </Sheet>
  );
}
