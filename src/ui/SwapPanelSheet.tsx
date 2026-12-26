// ============================================================
// コマの差し替え（1.29.0）：選んだコマと中身を入れ替える相手を選ぶ一覧
//  ほかのページのコマ（作業用のページで作ったコマなど）も選べる
// ============================================================
import { bbox } from '../core/geometry';
import { panelLabels, readingOrder } from '../core/labels';
import { pageNo } from '../core/pageNo';
import type { ProjectDoc } from '../core/types';
import { PageArt } from '../render/PageArt';
import { Sheet } from './Sheet';

/** コマ1つだけの小さな見本（中の人物・吹き出しも描く） */
function PanelThumb({ doc, panelId }: { doc: ProjectDoc; panelId: string }) {
  const p = doc.panels[panelId];
  const page = doc.pages[p.pageId];
  const b = bbox(p.points);
  const pad = 12;
  return (
    <svg className="swap-thumb" viewBox={`${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <PageArt doc={doc} page={page} only={panelId} />
    </svg>
  );
}

function contentsText(doc: ProjectDoc, panelId: string) {
  const ids = doc.panels[panelId].memberIds;
  const n = (pick: (id: string) => boolean) => ids.filter(pick).length;
  const figs = n((id) => !!doc.figures[id]);
  const parts = n((id) => !!doc.parts[id]);
  const bubs = n((id) => !!doc.bubbles[id]);
  const out = [figs && `人物${figs}`, parts && `パーツ${parts}`, bubs && `吹き出し${bubs}`].filter(Boolean);
  return out.length ? out.join('・') : '中身なし';
}

export function SwapPanelSheet({
  doc,
  panelId,
  onPick,
  onClose,
}: {
  doc: ProjectDoc;
  panelId: string;
  onPick: (otherId: string, name: string) => void;
  onClose: () => void;
}) {
  const me = doc.panels[panelId];
  const myPageNo = pageNo(doc, me.pageId);
  const myLabels = panelLabels(doc.pages[me.pageId].panelIds.map((id) => doc.panels[id]));
  const myName = `P${myPageNo}・${myLabels.get(panelId) ?? 'コマ'}`;
  // 作業用に足したページ（後ろのページ）ほど使うので、後ろのページから並べる
  const groups = doc.pageOrder
    .map((pid) => {
      const panels = doc.pages[pid].panelIds.map((id) => doc.panels[id]);
      const labels = panelLabels(panels);
      const ids = readingOrder(panels).filter((id) => id !== panelId);
      return { pid, no: pageNo(doc, pid), ids, labels };
    })
    .filter((g) => g.ids.length > 0)
    .reverse();
  return (
    <Sheet title="コマを差し替え" onClose={onClose}>
      <p className="hint">
        選んだコマの中身（人物・パーツ・吹き出し・カメラ・背景・メモ）が、<b>{myName}</b> の枠にぴったり収まる大きさで入ります。
        今の中身は捨てずに、選んだコマのほうへ移ります（入れ替え）。↶ 取り消しで戻せます。
      </p>
      {groups.length === 0 && <p className="hint">ほかにコマがありません。ページを足して、そこに新しいコマを作ってください。</p>}
      {groups.map((g) => (
        <div key={g.pid} className="swap-group">
          <div className="swap-page">P{g.no}{g.pid === me.pageId ? '（このページ）' : ''}</div>
          <div className="menu-list">
            {g.ids.map((id) => {
              const locked = doc.panels[id].locked;
              const name = `P${g.no}・${g.labels.get(id) ?? 'コマ'}`;
              return (
                <button key={id} className="menu-item swap-item" disabled={locked || me.locked} onClick={() => onPick(id, name)}>
                  <PanelThumb doc={doc} panelId={id} />
                  <span className="swap-text">
                    <span>{name}</span>
                    <small>{locked ? 'ロック中のため選べません' : contentsText(doc, id)}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </Sheet>
  );
}
