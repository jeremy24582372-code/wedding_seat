/**
 * Per-activity backup bookkeeping.
 *
 * Optional fields on the event record: `lastExportedAt`, `changeCountSinceBackup`,
 * `backedUpImports` and `restorePoint` (a summary; its data is in the settings store).
 *
 * Optional field in the seating state: `largeImport`, the mark a large import leaves.
 * It travels with the data, so clearing, restoring, undo and redo need no tracking.
 * `includes` names every large import the data holds. A backup records those, and a
 * mark that was never recorded still needs one.
 */
import { normalizeSeatingState } from './seatingIntegrity.js';

export const LEGACY_LAST_BACKUP_KEY = 'wedding-seating-last-backup-exported-at:v1';
export const LEGACY_CHANGE_COUNT_KEY = 'wedding-seating-backup-change-count:v1';

export const restorePointSettingId = eventId => `restore-point:${eventId}`;

const IMPORTS_KEPT = 20;

/** The state with the mark of a large import that has just been applied to it. */
export function markLargeImport(state, sourceRows) {
  const importedAt = new Date().toISOString();
  const includes = [...(state.largeImport?.includes ?? []), importedAt].slice(-IMPORTS_KEPT);
  return { ...state, largeImport: { sourceRows, importedAt, includes } };
}

/** For copies and backup files, which start their own bookkeeping. */
export function withoutLargeImport(state) {
  if (!state?.largeImport) return state;
  const copy = { ...state };
  delete copy.largeImport;
  return copy;
}

export function addBackedUpImports(recorded = [], included = []) {
  return [...new Set([...recorded, ...included])].slice(-IMPORTS_KEPT);
}

/** The optional backup fields of a record, leaving out empty ones. */
export function pickBackupMeta(record = {}) {
  const meta = {};
  const changes = Math.floor(Number(record.changeCountSinceBackup));
  if (changes > 0) meta.changeCountSinceBackup = changes;
  if (record.backedUpImports?.length > 0) meta.backedUpImports = record.backedUpImports;
  if (record.restorePoint?.createdAt) meta.restorePoint = record.restorePoint;
  return meta;
}

/** An event record for a new copy: nothing about the original's backups applies. */
export function withoutBackupMeta(record = {}) {
  const copy = { ...record };
  delete copy.changeCountSinceBackup;
  delete copy.backedUpImports;
  delete copy.restorePoint;
  return copy;
}

/** What the screen needs to know, including edits that are not written yet. */
export function getBackupStatus(event, pending = null, state = null) {
  const unsaved = pending && pending.eventId === event?.id ? pending : null;
  const mark = state?.largeImport;
  return {
    lastExportedAt: event?.lastExportedAt ?? null,
    changeCount: (event?.changeCountSinceBackup ?? 0) + (unsaved?.edits?.length ?? 0),
    // Only while no backup holds it.
    largeImport: mark && !event?.backedUpImports?.includes(mark.importedAt) ? mark : null,
    restorePoint: event?.restorePoint ?? null,
  };
}

/** True when two states hold the same seating data, ignoring key order and `lastSaved`. */
export function sameSeatingContent(left, right) {
  return left === right || contentKey(left) === contentKey(right);
}

function contentKey(state) {
  const content = { ...normalizeSeatingState(state), lastSaved: null };
  return JSON.stringify(content, (_key, value) => (
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value
  ));
}
