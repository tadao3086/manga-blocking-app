// 体型（1.37.0）：人物の「その他」の中。ふつう・3頭身・2頭身（ミニキャラ）
import { BODY_TYPES } from '../core/figureModel';
import type { BodyType } from '../core/types';

export function BodyTypePick({ value, onPick }: { value: BodyType | null; onPick: (b: BodyType | null) => void }) {
  return (
    <>
      <h3 className="sheet-sub">体型（ミニキャラ）</h3>
      <div className="seg">
        {BODY_TYPES.map((b) => (
          <button key={b.id} data-tour={`body-${b.id}`} className={`seg-item ${(value ?? 'normal') === b.id ? 'active' : ''}`} onClick={() => onPick(b.id === 'normal' ? null : b.id)}>
            {b.name}
          </button>
        ))}
      </div>
      <p className="hint">ミニキャラは、リアクションやコマの隅の添えに。補助情報シートに「Aのミニキャラ（2頭身）」と書かれます。見分けの目印は、キャラの「目印」がそのまま使われます。</p>
    </>
  );
}
