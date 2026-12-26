import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

/** 下から出るシート。右上の×で必ず閉じられる。背景タップでも閉じる */
export function Sheet({ title, onClose, children, clear }: { title: string; onClose: () => void; children: ReactNode; /** うしろの編集画面を暗くしない（見ながら調整するとき） */ clear?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`sheet-backdrop ${clear ? 'clear' : ''}`} onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" data-tour="sheet-close" onClick={onClose} aria-label="閉じる">
            <Icon name="close" />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmSheet({
  title,
  message,
  okLabel,
  danger,
  onOk,
  onClose,
}: {
  title: string;
  message: ReactNode;
  okLabel: string;
  danger?: boolean;
  onOk: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="confirm-msg">{message}</div>
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>
          やめる
        </button>
        <button
          data-tour="confirm-ok"
          className={danger ? 'btn btn-danger' : 'btn btn-primary'}
          onClick={() => {
            onOk();
            onClose();
          }}
        >
          {okLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function TextInputSheet({
  title,
  initial,
  placeholder,
  okLabel,
  note,
  numeric,
  onOk,
  onClose,
}: {
  title: string;
  initial: string;
  placeholder?: string;
  note?: string;
  /** 数字のキーボードを出す */
  numeric?: boolean;
  okLabel: string;
  onOk: (v: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = (new FormData(e.currentTarget).get('v') as string).trim();
          if (!v) return;
          onOk(v);
          onClose();
        }}
      >
        {note && <p className="sheet-text">{note}</p>}
        <input className="text-input" name="v" defaultValue={initial} placeholder={placeholder} autoFocus maxLength={60} inputMode={numeric ? 'numeric' : undefined} />
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            やめる
          </button>
          <button type="submit" className="btn btn-primary">
            {okLabel}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** 画面下に一瞬出るお知らせ */
export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return <div className="toast">{text}</div>;
}
