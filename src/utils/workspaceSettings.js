export const WORKSPACE_SETTINGS_STORAGE_KEY = 'wedding-seating-workspace-settings:v1';

export const DEFAULT_FLOOR_PLAN_SETTINGS = {
  zoom: 0.85,
  snapEnabled: true,
  guidesEnabled: true,
  tablesLocked: false,
};

export const DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS = {
  layoutMode: 'aligned-grid',
  horizontal: 31,
  vertical: 16,
  guestNameFontScale: 1.4,
  showTableOccupancy: true,
};

export const DEFAULT_WORKSPACE_SETTINGS = {
  floorPlan: DEFAULT_FLOOR_PLAN_SETTINGS,
  floorDesignExport: DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS,
};

export function normalizeWorkspaceSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  return {
    floorPlan: normalizeFloorPlanSettings(source.floorPlan),
    floorDesignExport: normalizeFloorDesignExportSettings(source.floorDesignExport),
  };
}

export function normalizeFloorPlanSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  return {
    zoom: clampNumber(source.zoom, 0.3, 2, DEFAULT_FLOOR_PLAN_SETTINGS.zoom),
    snapEnabled: source.snapEnabled !== false,
    guidesEnabled: source.guidesEnabled !== false,
    tablesLocked: source.tablesLocked === true,
  };
}

export function normalizeFloorDesignExportSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  return {
    layoutMode: source.layoutMode === 'source-position' ? 'source-position' : 'aligned-grid',
    horizontal: clampInteger(source.horizontal, 0, 40, DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS.horizontal),
    vertical: clampInteger(source.vertical, 0, 16, DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS.vertical),
    guestNameFontScale: clampNumber(
      source.guestNameFontScale,
      0.7,
      1.4,
      DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS.guestNameFontScale
    ),
    showTableOccupancy: source.showTableOccupancy !== false,
  };
}

export function readWorkspaceSettings(storage = getBrowserStorage()) {
  try {
    if (!storage?.getItem) return DEFAULT_WORKSPACE_SETTINGS;
    const raw = storage.getItem(WORKSPACE_SETTINGS_STORAGE_KEY);
    return normalizeWorkspaceSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_WORKSPACE_SETTINGS;
  }
}

export function persistWorkspaceSettings(settings, storage = getBrowserStorage()) {
  try {
    if (!storage?.setItem) return;
    storage.setItem(
      WORKSPACE_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizeWorkspaceSettings(settings))
    );
  } catch {
    // Workspace preferences are convenience state; the app remains usable without storage.
  }
}

function clampInteger(value, min, max, fallback) {
  return Math.round(clampNumber(value, min, max, fallback));
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function getBrowserStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
