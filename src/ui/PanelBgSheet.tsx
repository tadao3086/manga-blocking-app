// ============================================================
// コマの背景と枠（1.35.0）。コマを選んで下のバーの「背景」から開く。
// 選んだ背景は画像ネーム（PNG）にも描かれ、補助情報シートにも「背景：集中線」のように書かれる。
// ============================================================
import { produce } from 'immer';
import { useMemo } from 'react';
import { addFigure, applyTemplate, createProject, PANEL_BGS, setPanelBg } from '../core/ops';
import type { Panel, PanelBg } from '../core/types';
import { PageArt } from '../render/PageArt';
import { Sheet } from './Sheet';

/** 見本：1コマのページに人物を1人置き、背景だけ変えて描く */
function useSamples() {
  return useMemo(() => {
    const base = produce(createProject('見本'), (d) => {
      const pg = d.pageOrder[0];
      d.pages[pg].height = d.pages[pg].width; // 正方形
      applyTemplate(d, pg, 't1');
      const p = d.panels[d.pages[pg].panelIds[0]];
      addFigure(d, pg, { x: (p.points[0].x + p.points[1].x) / 2, y: (p.points[0].y + p.points[2].y) / 2 }, null);
    });
    const pg = base.pageOrder[0];
    const pid = base.pages[pg].panelIds[0];
    const make = (bg: PanelBg | null) => produce(base, (d) => setPanelBg(d, pid, bg));
    return { pg, none: make(null), bgs: Object.fromEntries(PANEL_BGS.map((b) => [b.id, make(b.id)])) };
  }, []);
}

export function PanelBgSheet({
  panel,
  onBg,
  onFrame,
  onClose,
}: {
  panel: Panel;
  onBg: (bg: PanelBg | null) => void;
  onFrame: (frameless: boolean) => void;
  onClose: () => void;
}) {
  const s = useSamples();
  const preview = (doc: typeof s.none) => {
    const page = doc.pages[s.pg];
    return (
      <svg viewBox={`0 0 ${page.width} ${page.height}`} className="preview-svg bg-preview">
        <PageArt doc={doc} page={page} />
      </svg>
    );
  };
  return (
    <Sheet title="コマの背景" onClose={onClose}>
      <p className="hint">選んだ背景は、画像ネーム（PNG）にも描かれ、補助情報シートにも書かれます。</p>
      <div className="pick-grid bg-grid">
        {PANEL_BGS.map((b) => (
          <button key={b.id} data-tour={`bg-${b.id}`} className={`pick-item ${panel.bg === b.id ? 'active' : ''}`} onClick={() => onBg(b.id)}>
            {preview(s.bgs[b.id])}
            <span>{b.name}</span>
            <small>{b.use}</small>
          </button>
        ))}
        <button data-tour="bg-none" className={`pick-item ${!panel.bg ? 'active' : ''}`} onClick={() => onBg(null)}>
          {preview(s.none)}
          <span>ふつう</span>
          <small>背景はAIに任せる</small>
        </button>
      </div>
      <h3 className="sheet-sub">コマの枠</h3>
      <div className="seg">
        <button className={`seg-item ${panel.frame !== 'none' ? 'active' : ''}`} onClick={() => onFrame(false)}>
          枠あり
        </button>
        <button data-tour="frame-none" className={`seg-item ${panel.frame === 'none' ? 'active' : ''}`} onClick={() => onFrame(true)}>
          枠なし<small>間・回想に</small>
        </button>
      </div>
      <p className="hint">「枠なし」のコマは、編集画面では薄い点線で見え、画像ネームでは枠線を描きません。</p>
    </Sheet>
  );
}
