// ============================================================
// バックアップの声かけのきまり
// 前回のバックアップ（一度もなければ作った日）から BACKUP_REMIND_DAYS 日以上たち、
// その後に作品を変えていたら声をかける。「あとで」を押したら翌日まで出さない。
// ============================================================
export const BACKUP_REMIND_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export interface BackupStatus {
  /** 声をかけるか */
  remind: boolean;
  /** 前回のバックアップ（なければ作った日）から何日か */
  days: number;
  /** 一度もバックアップしていない */
  never: boolean;
}

export function backupStatus(
  doc: { createdAt: number; updatedAt: number },
  lastExportAt: number | null | undefined,
  snoozeUntil: number | null | undefined,
  now = Date.now(),
): BackupStatus {
  const base = lastExportAt ?? doc.createdAt;
  const days = Math.floor((now - base) / DAY);
  const changed = lastExportAt == null || doc.updatedAt > lastExportAt;
  const snoozed = snoozeUntil != null && now < snoozeUntil;
  return { remind: changed && days >= BACKUP_REMIND_DAYS && !snoozed, days, never: lastExportAt == null };
}

export const snoozeUntilTomorrow = (now = Date.now()) => now + DAY;
