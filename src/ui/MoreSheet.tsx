// 選択中のものの「その他」メニュー：（コマなら）カメラ・重なり順・ロック・所属コマ・（コマなら）はみ出し許可・断ち切り・削除
import type { ReactNode } from 'react';
import type { LayerMove } from '../core/ops';
import type { ProjectDoc } from '../core/types';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

const LAYER: { id: LayerMove; name: string }[] = [
  { id: 'front', name: '最前面' },
  { id: 'forward', name: '前面へ' },
  { id: 'backward', name: '背面へ' },
  { id: 'back', name: '最背面' },
];

export function MoreSheet({
  doc,
  id,
  kindName,
  labels,
  onLayer,
  onLock,
  onOwner,
  onOwnerAuto,
  onOverflow,
  onBleed,
  onTextName,
  onCamera,
  cameraLabel,
  onDelete,
  onClose,
  extra,
}: {
  doc: ProjectDoc;
  id: string;
  kindName: string;
  labels: Map<string, string>;
  onLayer: (m: LayerMove) => void;
  onLock: (locked: boolean) => void;
  onOwner?: (panelId: string | null) => void;
  onOwnerAuto?: () => void;
  onOverflow?: (allow: boolean) => void;
  onBleed?: () => void;
  onTextName?: () => void;
  /** コマのカメラ（俯瞰・あおりなど）。1.19.0 でバーから移した */
  onCamera?: () => void;
  cameraLabel?: string | null;
  onDelete: () => void;
  onClose: () => void;
  /** 種類ごとの追加の項目（吹き出しの置き方など） */
  extra?: ReactNode;
}) {
  const panel = doc.panels[id];
  const el = doc.figures[id] ?? doc.bubbles[id] ?? doc.parts[id];
  const locked = !!(panel ?? el)?.locked;
  const page = doc.pages[(panel ?? el)!.pageId];
  return (
    <Sheet title={`${kindName}のその他`} onClose={onClose}>
      <h3 className="sheet-sub">重なり順{panel ? '（コマどうし）' : ''}</h3>
      <div className="seg">
        {LAYER.map((l) => (
          <button key={l.id} data-tour={`layer-${l.id}`} className="seg-item" onClick={() => onLayer(l.id)}>
            {l.name}
          </button>
        ))}
      </div>

      <div className="menu-list">
        {panel && onCamera && (
          <button className="menu-item" data-tour="more-camera" onClick={onCamera}>
            <Icon name="camera" /> カメラ（俯瞰・あおりなどの角度）{cameraLabel ? `：${cameraLabel}` : ''}
          </button>
        )}
        <label className="menu-item switch-row">
          <Icon name="lock" /> ロック（動かない・変形しない）
          <input type="checkbox" checked={locked} onChange={(e) => onLock(e.target.checked)} />
        </label>
        {panel && onOverflow && (
          <label className="menu-item switch-row">
            <Icon name="crop" /> はみ出し許可（中の人物・吹き出しを枠の外に出す）
            <input type="checkbox" checked={panel.allowOverflow} onChange={(e) => onOverflow(e.target.checked)} />
          </label>
        )}
        {panel && onTextName && (
          <button className="menu-item" data-tour="more-textname" onClick={onTextName}>
            <Icon name="edit" /> テキストネーム（このコマのメモ）{panel.textName.trim() ? '：あり' : ''}
          </button>
        )}
        {panel && onBleed && (
          <button className="menu-item" data-tour="more-bleed" onClick={onBleed}>
            <Icon name="bleed" /> 断ち切り（ページの端まで伸ばす）
          </button>
        )}
      </div>

      {extra}

      {el && onOwner && (
        <>
          <h3 className="sheet-sub">
            所属コマ（今：{el.panelId ? labels.get(el.panelId) ?? 'コマ' : 'なし'}・{el.panelFixed ? '手動' : '自動'}）
          </h3>
          <div className="chip-list">
            <button className={`chip ${!el.panelFixed ? 'active' : ''}`} onClick={onOwnerAuto}>
              自動（置いた位置で決める）
            </button>
            {page.panelIds.map((pid) => (
              <button key={pid} className={`chip ${el.panelFixed && el.panelId === pid ? 'active' : ''}`} onClick={() => onOwner(pid)}>
                {labels.get(pid) ?? 'コマ'}
              </button>
            ))}
            <button className={`chip ${el.panelFixed && !el.panelId ? 'active' : ''}`} onClick={() => onOwner(null)}>
              どのコマにも属さない
            </button>
          </div>
          <p className="hint">枠をまたぐ人物・吹き出しを、どのコマのものとして扱うかを決めます。補助情報シートにも書き出されます。</p>
        </>
      )}

      <div className="menu-list">
        <button className="menu-item danger" onClick={onDelete}>
          <Icon name="trash" /> {kindName}を削除
        </button>
      </div>
    </Sheet>
  );
}
