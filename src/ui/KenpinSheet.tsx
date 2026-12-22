// 検品（2026-12-22〜）：ネームを見直すための3つの見え方の入口
import { Sheet } from './Sheet';

export type KenpinViewKind = 'lines' | 'art' | 'mini';

export function KenpinSheet({ onView, onClose }: { onView: (v: KenpinViewKind) => void; onClose: () => void }) {
  return (
    <Sheet title="検品" onClose={onClose}>
      <p className="hint">見え方を変えて、ネームを見直します。</p>
      <div className="kenpin-list">
        <button className="kenpin-item" onClick={() => onView('lines')}>
          <strong>セリフだけで読む</strong>
          <span>絵を隠して、話す順番・だれの声か・同じ言葉の重なりを確かめます。</span>
        </button>
        <button className="kenpin-item" onClick={() => onView('art')}>
          <strong>絵だけで見る</strong>
          <span>吹き出しを消して、セリフなしでも目的・気持ち・動きのつながりが伝わるかを見ます。</span>
        </button>
        <button className="kenpin-item" onClick={() => onView('mini')}>
          <strong>縮小して並べる</strong>
          <span>最初に目が行く所・最後に残る所、見せ場や段の形のくり返し、スマホの大きさで読めるかを見ます。</span>
        </button>
      </div>
    </Sheet>
  );
}
