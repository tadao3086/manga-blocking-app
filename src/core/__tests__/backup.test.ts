import { describe, expect, it } from 'vitest';
import { backupStatus, BACKUP_REMIND_DAYS } from '../backupRule';

const DAY = 86400000;
const now = Date.UTC(2026, 10, 26);
describe('バックアップの声かけ', () => {
  it('一度もしていない作品は、作って7日たったら声をかける', () => {
    expect(BACKUP_REMIND_DAYS).toBe(7);
    expect(backupStatus({ createdAt: now - 6 * DAY, updatedAt: now - DAY }, null, null, now).remind).toBe(false);
    const st = backupStatus({ createdAt: now - 7 * DAY, updatedAt: now - DAY }, null, null, now);
    expect(st).toEqual({ remind: true, days: 7, never: true });
  });
  it('前回のバックアップから7日たっても、その後に変えていなければ声をかけない', () => {
    expect(backupStatus({ createdAt: now - 30 * DAY, updatedAt: now - 20 * DAY }, now - 10 * DAY, null, now).remind).toBe(false);
    expect(backupStatus({ createdAt: now - 30 * DAY, updatedAt: now - 2 * DAY }, now - 10 * DAY, null, now).remind).toBe(true);
  });
  it('「あとで」の期限までは声をかけない', () => {
    const doc = { createdAt: now - 30 * DAY, updatedAt: now - DAY };
    expect(backupStatus(doc, null, now + 1000, now).remind).toBe(false);
    expect(backupStatus(doc, null, now - 1000, now).remind).toBe(true);
  });
});
