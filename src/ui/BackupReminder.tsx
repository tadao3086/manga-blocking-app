// ============================================================
// バックアップの声かけ（ホーム・作品のページ一覧の上に出す）
// ============================================================
import { BACKUP_REMIND_DAYS, backupStatus, snoozeUntilTomorrow } from '../core/backupRule';
import type { ProjectDoc } from '../core/types';
import type { MetaRecord } from '../storage/db';
import { snoozeBackup } from '../storage/db';
import { exportProject } from './backup';

export function remindersFor(docs: ProjectDoc[], meta: Map<string, MetaRecord>, now = Date.now()) {
  return docs
    .map((doc) => ({ doc, st: backupStatus(doc, meta.get(doc.id)?.lastExportAt, meta.get(doc.id)?.snoozeUntil, now) }))
    .filter((x) => x.st.remind);
}

export function BackupReminder({
  items,
  toast,
  onChanged,
}: {
  items: ReturnType<typeof remindersFor>;
  toast: (t: string) => void;
  onChanged: () => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="notice-card backup-notice" role="status">
      <strong>バックアップをおすすめします</strong>
      <p>作品はこの端末の中だけに保存されています。<b>ホーム画面のアイコンを消すと、作品も消えます。</b>ファイルに書き出しておきましょう（{BACKUP_REMIND_DAYS}日ごとにお知らせします）。</p>
      {items.map(({ doc, st }) => (
        <div key={doc.id} className="backup-row">
          <span>
            「{doc.name}」
            <small>{st.never ? `まだ一度もバックアップしていません（作ってから${st.days}日）` : `前回のバックアップから${st.days}日`}</small>
          </span>
          <div className="backup-actions">
            <button
              className="btn btn-small btn-primary"
              onClick={async () => {
                const r = await exportProject(doc);
                if (r === 'cancelled') return;
                toast('バックアップを書き出しました');
                onChanged();
              }}
            >
              今すぐバックアップ
            </button>
            <button
              className="btn btn-small"
              onClick={async () => {
                await snoozeBackup(doc.id, snoozeUntilTomorrow());
                onChanged();
              }}
            >
              あとで
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
