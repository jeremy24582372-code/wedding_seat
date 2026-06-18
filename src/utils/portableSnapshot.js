import { formatExportDate } from './exportShared.js';
import { buildJsonBackup } from './jsonExportBuilder.js';
import { normalizeSeatingStateFromFirebase } from './seatingIntegrity.js';
import {
  normalizeFloorDesignLabelOverrideStore,
  readAllFloorDesignLabelOverrides,
} from './floorDesignLabelOverrides.js';
import { normalizeWorkspaceSettings } from './workspaceSettings.js';

export const PORTABLE_SNAPSHOT_KIND = 'wedding-seating-portable-snapshot';
export const PORTABLE_SNAPSHOT_VERSION = 1;

export function buildPortableSnapshot(state, workspaceSettings = {}, storageAdapter) {
  return {
    kind: PORTABLE_SNAPSHOT_KIND,
    version: PORTABLE_SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    appState: buildJsonBackup(state),
    workspaceSettings: normalizeWorkspaceSettings(workspaceSettings),
    localStorage: {
      floorDesignLabelOverrides: readAllFloorDesignLabelOverrides(storageAdapter),
    },
  };
}

export function buildPortableSnapshotFileName(date = new Date()) {
  return `排座位完整備份_${formatExportDate(date)}.json`;
}

export function parsePortableSnapshot(jsonText) {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('快照內容不是有效物件');
    }
    return parsed;
  } catch (error) {
    throw new Error(`JSON 解析失敗：${error.message ?? '格式錯誤'}`, { cause: error });
  }
}

export function normalizePortableSnapshot(input, options = {}) {
  const importedAt = options.importedAt ?? new Date().toISOString();
  const normalizedInput = input && typeof input === 'object' && !Array.isArray(input) ? input : null;
  if (!normalizedInput) {
    throw new Error('快照內容不是有效物件');
  }

  if (normalizedInput.kind != null && normalizedInput.kind !== PORTABLE_SNAPSHOT_KIND) {
    throw new Error('這不是排座位工具的完整備份快照');
  }

  if (normalizedInput.kind === PORTABLE_SNAPSHOT_KIND) {
    if (normalizedInput.version !== PORTABLE_SNAPSHOT_VERSION) {
      throw new Error(`不支援的完整備份版本：${normalizedInput.version ?? '未知'}`);
    }

    return buildNormalizedSnapshotResult({
      source: 'portable',
      exportedAt: normalizedInput.exportedAt ?? null,
      appState: normalizedInput.appState,
      workspaceSettings: normalizedInput.workspaceSettings,
      localStorage: normalizedInput.localStorage,
      importedAt,
    });
  }

  return buildNormalizedSnapshotResult({
    source: 'legacy-json',
    exportedAt: normalizedInput.lastSaved ?? null,
    appState: normalizedInput,
    workspaceSettings: null,
    localStorage: null,
    importedAt,
  });
}

function buildNormalizedSnapshotResult({
  source,
  exportedAt,
  appState,
  workspaceSettings,
  localStorage,
  importedAt,
}) {
  assertRestorableAppState(appState);

  const restoredState = normalizeSeatingStateFromFirebase(appState);

  return {
    source,
    exportedAt,
    importedAt,
    appState: {
      ...restoredState,
      lastSaved: importedAt,
    },
    workspaceSettings: normalizeWorkspaceSettings(workspaceSettings),
    localStorage: {
      floorDesignLabelOverrides: normalizeFloorDesignLabelOverrideStore(
        localStorage?.floorDesignLabelOverrides
      ),
    },
  };
}

function assertRestorableAppState(appState) {
  if (!appState || typeof appState !== 'object' || Array.isArray(appState)) {
    throw new Error('快照缺少必要的賓客或桌次資料');
  }

  const hasGuests = isRestorableCollection(appState.guests);
  const hasTables = isRestorableCollection(appState.tables);

  if (!hasGuests || !hasTables) {
    throw new Error('快照缺少必要的賓客或桌次資料');
  }
}

function isRestorableCollection(value) {
  if (Array.isArray(value)) return true;
  return value && typeof value === 'object';
}
