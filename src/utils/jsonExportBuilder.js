import { withoutLargeImport } from './backupState.js';

export function buildJsonBackup(state) {
  // The import mark is this browser's reminder bookkeeping, not part of a backup.
  return withoutLargeImport(state) ?? {};
}
