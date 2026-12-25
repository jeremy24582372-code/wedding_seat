import { buildInitialState } from './seatingStateCore.js';

const STALE_BACKUP_DAYS = 7;
export const LARGE_IMPORT_ROWS = 20;
const CHANGE_COUNT_THRESHOLD = 25;

export function buildBackupReminder({
  state = {},
  activity = null,
  lastBackupExportedAt = null,
  importSummary = null,
  changeCountSinceBackup = 0,
  now = new Date(),
} = {}) {
  const hasActivityData = hasMeaningfulActivityData(state, activity);
  const backupTime = parseTime(lastBackupExportedAt);
  const nowTime = now instanceof Date ? now.getTime() : parseTime(now);
  const reasons = [];

  if (hasActivityData && !backupTime) {
    reasons.push({ id: 'no-backup', label: '尚未備份', severity: 'warning' });
  }

  if (hasActivityData && backupTime && Number.isFinite(nowTime)) {
    const ageDays = Math.floor((nowTime - backupTime) / 86400000);
    if (ageDays >= STALE_BACKUP_DAYS) {
      reasons.push({ id: 'stale-backup', label: '已 ' + ageDays + ' 天未備份', severity: 'warning' });
    }
  }

  // `importSummary` is a large import that no backup holds yet.
  const importSize = Number(importSummary?.sourceRows ?? 0);
  if (hasActivityData && importSize >= LARGE_IMPORT_ROWS) {
    reasons.push({ id: 'large-import', label: '大量匯入 ' + importSize + ' 列後尚未備份', severity: 'warning' });
  }

  if (hasActivityData && backupTime && changeCountSinceBackup >= CHANGE_COUNT_THRESHOLD) {
    reasons.push({ id: 'many-changes', label: '備份後已修改 ' + changeCountSinceBackup + ' 次', severity: 'notice' });
  }

  return {
    hasActivityData,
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

/**
 * False for an untouched activity: no guests or venue elements, and the tables are
 * still the unmoved blank ones it was created with (or cleared back to).
 */
export function hasMeaningfulActivityData(state = {}, activity = null) {
  if (['guests', 'partyRows', 'guestGroups', 'venueElements'].some(key => state[key]?.length > 0)) return true;
  if (Object.keys(state.tablePositions ?? {}).length > 0) return true;
  if (!state.tables) return false;
  const tables = describeTables(state.tables);
  return ![buildInitialState(activity ?? {}), buildInitialState()]
    .some(blank => describeTables(blank.tables) === tables);
}

function describeTables(tables) {
  return JSON.stringify(tables.map(table => [
    table.label,
    table.type,
    table.seats,
    table.rotation ?? 0,
    Boolean(table.customShape),
  ]));
}

function parseTime(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}