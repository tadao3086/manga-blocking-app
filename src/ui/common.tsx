import { useProject, type ProjectStore } from '../state/projectStore';
import { Icon } from './Icon';
import { signal } from './lessonSignals';

export function HistoryButtons({ store }: { store: ProjectStore }) {
  const { canUndo, canRedo } = useProject(store);
  return (
    <div className="history-btns">
      <button className="icon-btn" data-tour="undo" aria-label="取り消し" disabled={!canUndo} onClick={() => { signal('undo'); store.undo(); }}>
        <Icon name="undo" />
      </button>
      <button className="icon-btn" aria-label="やり直し" disabled={!canRedo} onClick={() => store.redo()}>
        <Icon name="redo" />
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
