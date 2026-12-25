import builtInExampleActivity from '../data/builtInExampleActivity.generated.js';
import { normalizeSeatingState } from './seatingIntegrity.js';
import { normalizeWorkspaceSettings } from './workspaceSettings.js';
import { buildFloorDesignLayoutModel } from './floorDesignLayoutModel.js';
import {
  buildFloorDesignLabelOverrideStorageKey,
  persistFloorDesignLabelOverrides,
} from './floorDesignLabelOverrides.js';
import { clearImportUrlStorage } from './importUrlStorage.js';

export function buildBuiltInExampleEventInput(now = new Date()) {
  const sample = cloneSample(builtInExampleActivity);
  assertNoUrlPayload(sample);

  const appState = {
    ...normalizeSeatingState(sample.appState),
    lastSaved: toIsoString(now),
  };
  const activity = sample.activity ?? {};

  return {
    name: String(activity.name ?? '匯入範例 - 匿名座位圖').trim() || '匯入範例 - 匿名座位圖',
    eventType: String(activity.eventType ?? 'wedding'),
    eventDate: '',
    venueName: '',
    estimatedGuestCount: appState.guests.length,
    tableCount: appState.tables.length,
    defaultTableCapacity: activity.defaultTableCapacity ?? appState.tables[0]?.seats ?? 10,
    defaultTableType: activity.defaultTableType ?? appState.tables[0]?.type ?? 'round',
    seatingMode: 'seat-level',
    lastExportedAt: null,
    appState,
  };
}

export function buildBuiltInExampleWorkspaceSettings() {
  return normalizeWorkspaceSettings(cloneSample(builtInExampleActivity.workspaceSettings));
}

export function getBuiltInExampleMetrics() {
  const appState = builtInExampleActivity.appState ?? {};
  return {
    guests: Array.isArray(appState.guests) ? appState.guests.length : 0,
    tables: Array.isArray(appState.tables) ? appState.tables.length : 0,
    partyRows: Array.isArray(appState.partyRows) ? appState.partyRows.length : 0,
    guestGroups: Array.isArray(appState.guestGroups) ? appState.guestGroups.length : 0,
    labelOverrides: Object.keys(builtInExampleActivity.floorDesignLabelOverrides ?? {}).length,
  };
}

export function installBuiltInExampleLocalStorage({
  appState,
  workspaceSettings,
  storage = getBrowserStorage(),
  overrideStorage = storage,
} = {}) {
  clearImportUrlStorage(storage);
  try {
    persistExampleFloorDesignLabelOverrides(appState, workspaceSettings, overrideStorage);
  } catch {
    // Floor-design label overrides are optional; the anonymized example still loads without them.
  }
}

function persistExampleFloorDesignLabelOverrides(appState, workspaceSettings, storage) {
  const overrides = builtInExampleActivity.floorDesignLabelOverrides ?? {};
  if (Object.keys(overrides).length === 0) return;

  const layoutModel = buildFloorDesignLayoutModel(
    appState,
    buildFloorDesignLayoutOptions(workspaceSettings)
  );
  const storageKey = buildFloorDesignLabelOverrideStorageKey(
    layoutModel.baseLayoutSignature ?? layoutModel.layoutSignature
  );
  persistFloorDesignLabelOverrides(storageKey, overrides, storage);
}

function buildFloorDesignLayoutOptions(workspaceSettings) {
  const normalized = normalizeWorkspaceSettings(workspaceSettings);
  const floorPlan = normalized.floorPlan;
  const floorDesignExport = normalized.floorDesignExport;

  return {
    layoutMode: floorDesignExport.layoutMode,
    minHorizontalTableGapMm: floorDesignExport.horizontal,
    minVerticalTableGapMm: floorDesignExport.vertical,
    guestNameFontScale: floorDesignExport.guestNameFontScale,
    showTableOccupancy: floorDesignExport.showTableOccupancy,
    canvasWidth: floorPlan.canvasWidth,
    canvasHeight: floorPlan.canvasHeight,
  };
}

function cloneSample(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function assertNoUrlPayload(value) {
  if (/https?:\/\//i.test(JSON.stringify(value))) {
    throw new Error('匯入範例含有 URL，已取消載入');
  }
}

function toIsoString(value) {
  if (value instanceof Date) return value.toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function getBrowserStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

