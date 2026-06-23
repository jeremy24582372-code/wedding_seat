const STALE_BACKUP_DAYS = 7;
const LARGE_IMPORT_ROWS = 20;
const CHANGE_COUNT_THRESHOLD = 25;

export function buildBackupReminder({
  state = {},
  lastBackupExportedAt = null,
  importSummary = null,
  changeCountSinceBackup = 0,
  now = new Date(),
} = {}) {
  const hasActivityData = hasMeaningfulActivityData(state);
  const backupTime = parseTime(lastBackupExportedAt);
  const nowTime = now instanceof Date ? now.getTime() : parseTime(now);
  const reasons = [];

  if (hasActivityData && !backupTime) {
    reasons.push({ id: 'no-backup', label: '尚未備份', severity: 'warning' });
  }

  if (backupTime && Number.isFinite(nowTime)) {
    const ageDays = Math.floor((nowTime - backupTime) / 86400000);
    if (ageDays >= STALE_BACKUP_DAYS) {
      reasons.push({ id: 'stale-backup', label: '已 ' + ageDays + ' 天未備份', severity: 'warning' });
    }
  }

  const importedAt = parseTime(importSummary?.importedAt);
  const importSize = Number(importSummary?.sourceRows ?? 0);
  if (importSize >= LARGE_IMPORT_ROWS && (!backupTime || importedAt > backupTime)) {
    reasons.push({ id: 'large-import', label: '大量匯入 ' + importSize + ' 列後尚未備份', severity: 'warning' });
  }

  if (changeCountSinceBackup >= CHANGE_COUNT_THRESHOLD) {
    reasons.push({ id: 'many-changes', label: '備份後已修改 ' + changeCountSinceBackup + ' 次', severity: 'notice' });
  }

  return {
    shouldRemind: reasons.some(reason => reason.severity === 'warning') || reasons.length > 0,
    severity: reasons.some(reason => reason.severity === 'warning') ? 'warning' : 'notice',
    reasons,
    message: reasons.length > 0 ? reasons.map(reason => reason.label).join('；') : '備份狀態正常',
    thresholds: {
      staleBackupDays: STALE_BACKUP_DAYS,
      largeImportRows: LARGE_IMPORT_ROWS,
      changeCount: CHANGE_COUNT_THRESHOLD,
    },
  };
}

function hasMeaningfulActivityData(state) {
  return (state.guests?.length ?? 0) > 0
    || (state.partyRows?.length ?? 0) > 0
    || (state.guestGroups?.length ?? 0) > 0
    || (state.tables?.length ?? 0) > 0;
}

function parseTime(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}