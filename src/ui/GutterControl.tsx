// ページ全体のコマの間隔（余白）をスライダーでまとめて調整する
import { useState } from 'react';
import { currentGutter, setGutter } from '../core/panelOps';
import type { ProjectStore } from '../state/projectStore';

export function GutterControl({ store, pageId }: { store: ProjectStore; pageId: string }) {
  const initial = currentGutter(store.current, pageId);
  const [value, setValue] = useState(Math.round(initial ?? 30));
  if (initial === null) {
    return <div className="gutter-row muted">コマの間隔：向かい合うコマがないため調整できません</div>;
  }
  const end = () => store.commit();
  return (
    <div className="gutter-row">
      <div className="gutter-head">
        <span>コマの間隔</span>
        <strong>{value}</strong>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        aria-label="コマの間隔"
        onPointerDown={() => store.begin()}
        onChange={(e) => {
          const v = Number(e.target.value);
          setValue(v);
          store.live((d) => setGutter(d, pageId, v));
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyUp={end}
        onBlur={end}
      />
      <p className="hint">向かい合うコマどうしの間隔をそろえます（ページの外側の余白は変わりません）。</p>
    </div>
  );
}
