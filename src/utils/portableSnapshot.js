import { formatExportDate } from './exportShared.js';
import { buildJsonBackup } from './jsonExportBuilder.js';
import { normalizeSeatingState } from './seatingIntegrity.js';
import {
  normalizeFloorDesignLabelOverrideStore,
  readAllFloorDesignLabelOverrides,
} from './floorDesignLabelOverrides.js';
import {
  normalizeFloorDesignVenueOverrideStore,
  readAllFloorDesignVenueOverrides,
} from './floorDesignVenueOverrides.js';
import {
  normalizeFloorDesignTableOverrideStore,
  readAllFloorDesignTableOverrides,
} from './floorDesignTableOverrides.js';
import { normalizeWorkspaceSettings } from './workspaceSettings.js';
import { createEventStorage } from './eventSettings.js';

export const PORTABLE_SNAPSHOT_KIND = 'wedding-seating-portable-snapshot';
export const PORTABLE_SNAPSHOT_VERSION = 2;
export const PORTABLE_SNAPSHOT_SCHEMA_VERSION = 2;
export const SUPPORTED_PORTABLE_SNAPSHOT_VERSIONS = [1, 2];

export function buildPortableSnapshot(state, workspaceSettings = {}, storageAdapter, options = {}) {
  const exportedAt = new Date().toISOString();
  // Position overrides belong to the activity being exported.
  const overrideStorage = storageAdapter === undefined && options.activity?.id
    ? createEventStorage(options.activity.id)
    : storageAdapter;
  return {
    kind: PORTABLE_SNAPSHOT_KIND,
    version: PORTABLE_SNAPSHOT_VERSION,
    schemaVersion: PORTABLE_SNAPSHOT_SCHEMA_VERSION,
    exportedAt,
    activity: normalizeActivityMetadata(options.activity, {
      exportedAt,
      fallbackName: '排座活動',
      state,
    }),
    appState: buildJsonBackup(state),
    workspaceSettings: normalizeWorkspaceSettings(workspaceSettings),
    localStorage: {
      floorDesignLabelOverrides: readAllFloorDesignLabelOverrides(overrideStorage),
      floorDesignVenueOverrides: readAllFloorDesignVenueOverrides(overrideStorage),
      floorDesignTableOverrides: readAllFloorDesignTableOverrides(overrideStorage),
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
    throw new Error('這不是排座位工具可匯入的完整快照');
  }

  if (normalizedInput.kind === PORTABLE_SNAPSHOT_KIND) {
    const version = normalizedInput.version ?? 1;
    if (!SUPPORTED_PORTABLE_SNAPSHOT_VERSIONS.includes(version)) {
      throw new Error(`不支援的完整備份版本：${normalizedInput.version ?? '未知'}`);
    }

    return buildNormalizedSnapshotResult({
      source: 'portable',
      version,
      exportedAt: normalizedInput.exportedAt ?? null,
      activity: version >= 2 ? normalizedInput.activity : null,
      appState: normalizedInput.appState,
      workspaceSettings: normalizedInput.workspaceSettings,
      localStorage: normalizedInput.localStorage,
      importedAt,
    });
  }

  return buildNormalizedSnapshotResult({
    source: 'legacy-json',
    version: null,
    exportedAt: normalizedInput.lastSaved ?? null,
    activity: null,
    appState: normalizedInput,
    workspaceSettings: null,
    localStorage: null,
    importedAt,
  });
}

export function normalizeActivityMetadata(input, options = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const exportedAt = options.exportedAt ?? new Date().toISOString();
  const state = options.state ?? {};
  const name = String(source.name ?? options.fallbackName ?? '未命名活動').trim() || '未命名活動';

  return {
    id: source.id != null ? String(source.id) : null,
    schemaVersion: Number.isInteger(source.schemaVersion) ? source.schemaVersion : 1,
    name,
    eventType: String(source.eventType ?? 'wedding'),
    eventDate: String(source.eventDate ?? ''),
    venueName: String(source.venueName ?? ''),
    estimatedGuestCount: Number.isInteger(source.estimatedGuestCount) ? source.estimatedGuestCount : null,
    tableCount: Number.isInteger(source.tableCount) ? source.tableCount : null,
    defaultTableSize: Number.isInteger(source.defaultTableSize) ? source.defaultTableSize : (Number.isInteger(source.defaultTableCapacity) ? source.defaultTableCapacity : 10),
    defaultTableCapacity: Number.isInteger(source.defaultTableCapacity) ? source.defaultTableCapacity : (Number.isInteger(source.defaultTableSize) ? source.defaultTableSize : 10),
    defaultTableType: String(source.defaultTableType ?? 'round'),
    seatingMode: 'seat-level',
    createdAt: source.createdAt ?? state.lastSaved ?? exportedAt,
    updatedAt: source.updatedAt ?? state.lastSaved ?? exportedAt,
    lastExportedAt: exportedAt,
  };
}

function buildNormalizedSnapshotResult({
  source,
  version,
  exportedAt,
  activity,
  appState,
  workspaceSettings,
  localStorage,
  importedAt,
}) {
  assertRestorableAppState(appState);

  const restoredState = normalizeSeatingState(appState);

  return {
    source,
    version,
    exportedAt,
    importedAt,
    activity: activity ? normalizeActivityMetadata(activity, { exportedAt: exportedAt ?? importedAt, state: appState }) : null,
    appState: {
      ...restoredState,
      lastSaved: importedAt,
    },
    // Old JSON backups carry no settings; the values below are then only defaults.
    includesWorkspaceSettings: Boolean(workspaceSettings),
    workspaceSettings: normalizeWorkspaceSettings(workspaceSettings),
    localStorage: {
      floorDesignLabelOverrides: normalizeFloorDesignLabelOverrideStore(
        localStorage?.floorDesignLabelOverrides
      ),
      floorDesignVenueOverrides: normalizeFloorDesignVenueOverrideStore(
        localStorage?.floorDesignVenueOverrides
      ),
      floorDesignTableOverrides: normalizeFloorDesignTableOverrideStore(
        localStorage?.floorDesignTableOverrides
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