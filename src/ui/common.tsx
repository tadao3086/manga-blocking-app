import { useProject, type ProjectStore } from '../state/projectStore';
import { Icon } from './Icon';
import { signal } from './lessonSignals';

export function HistoryButtons({ store }: { store: ProjectStore }) {
  const { canUndo, canRedo } = useProject(store);
  return (
    <div className="history-btns">
      <button className="icon-btn" data-tour="undo" aria-label="取り消し" title="取り消し（ひとつ前に戻す）" disabled={!canUndo} onClick={() => { signal('undo'); store.undo(); }}>
        <Icon name="undo" />
        <span className="hb-text">取り消し</span>
      </button>
      <button className="icon-btn" aria-label="やり直し" title="やり直し（取り消したことを戻す）" disabled={!canRedo} onClick={() => store.redo()}>
        <Icon name="redo" />
        <span className="hb-text">やり直し</span>
      </button>
    </div>
  );
}

export function SaveBadge({ store }: { store: ProjectStore }) {
  const { saveStatus } = useProject(store);
  if (saveStatus === 'error') return <span className="save-badge error">保存失敗</span>;
  if (saveStatus === 'saving') return <span className="save-badge saving">保存中</span>;
  return (
    <span className="save-badge saved" aria-label="保存済み">
      <Icon name="check" size={14} />
      <span className="save-text">保存済み</span>
    </span>
  );
}
