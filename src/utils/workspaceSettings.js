import {
  DEFAULT_CANVAS_WIDTH,
  DEFAULT_CANVAS_HEIGHT,
  MIN_CANVAS_SIZE,
  MAX_CANVAS_SIZE,
} from './constants.js';
import { MAX_FLOOR_PLAN_ZOOM, MIN_FLOOR_PLAN_ZOOM } from './floorPlanTouch.js';

export const WORKSPACE_SETTINGS_STORAGE_KEY = 'wedding-seating-workspace-settings:v1';

export const DEFAULT_FLOOR_PLAN_SETTINGS = {
  zoom: 0.65,
  snapEnabled: true,
  guidesEnabled: true,
  tablesLocked: false,
  gridSize: 40,
  canvasWidth: DEFAULT_CANVAS_WIDTH,
  canvasHeight: DEFAULT_CANVAS_HEIGHT,
};

export const DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS = {
  layoutMode: 'aligned-grid',
  horizontal: 31,
  vertical: 16,
  guestNameFontScale: 1.4,
  showTableOccupancy: true,
  contentOffsetY: 0,
  centerAisleGap: 8,
};

export const DEFAULT_COUPLE_NAMES = {
  groomName: 'Jeremy',
  brideName: 'Yuri',
};

export const DEFAULT_WORKSPACE_SETTINGS = {
  coupleNames: DEFAULT_COUPLE_NAMES,
  floorPlan: DEFAULT_FLOOR_PLAN_SETTINGS,
  floorDesignExport: DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS,
};

export function normalizeWorkspaceSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  return {
    coupleNames: normalizeCoupleNames(source.coupleNames),
    floorPlan: normalizeFloorPlanSettings(source.floorPlan),
    floorDesignExport: normalizeFloorDesignExportSettings(source.floorDesignExport),
  };
}

export function normalizeCoupleNames(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  return {
    groomName: normalizeCoupleName(source.groomName, DEFAULT_COUPLE_NAMES.groomName),
    brideName: normalizeCoupleName(source.brideName, DEFAULT_COUPLE_NAMES.brideName),
  };
}

export function formatCoupleNames(value, separator = ' & ') {
  const names = normalizeCoupleNames(value);
  const groomName = names.groomName.trim() || DEFAULT_COUPLE_NAMES.groomName;
  const brideName = names.brideName.trim() || DEFAULT_COUPLE_NAMES.brideName;
  return `${groomName}${separator}${brideName}`;
}

export function formatCoupleNamesForAria(value) {
  return formatCoupleNames(value, ' and ');
}

export function normalizeFloorPlanSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  return {
    zoom: clampNumber(source.zoom, MIN_FLOOR_PLAN_ZOOM, MAX_FLOOR_PLAN_ZOOM, DEFAULT_FLOOR_PLAN_SETTINGS.zoom),
    snapEnabled: source.snapEnabled !== false,
    guidesEnabled: source.guidesEnabled !== false,
    tablesLocked: source.tablesLocked === true,
    gridSize: clampInteger(source.gridSize, 10, 120, DEFAULT_FLOOR_PLAN_SETTINGS.gridSize),
    canvasWidth: clampInteger(source.canvasWidth, MIN_CANVAS_SIZE, MAX_CANVAS_SIZE, DEFAULT_FLOOR_PLAN_SETTINGS.canvasWidth),
    canvasHeight: clampInteger(source.canvasHeight, MIN_CANVAS_SIZE, MAX_CANVAS_SIZE, DEFAULT_FLOOR_PLAN_SETTINGS.canvasHeight),
  };
}

/**
 * The floor plan settings that undo and redo: the canvas size is part of the design.
 * Zoom, grid, snapping, guides and the table lock only change how one works on it.
 */
export function pickUndoableFloorPlanSettings(settings) {
  if (!settings) return null;
  return { canvasWidth: settings.canvasWidth, canvasHeight: settings.canvasHeight };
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
      1.8,
      DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS.guestNameFontScale
    ),
    showTableOccupancy: source.showTableOccupancy !== false,
    contentOffsetY: clampInteger(source.contentOffsetY, 0, 40, DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS.contentOffsetY),
    centerAisleGap: clampInteger(source.centerAisleGap, 0, 30, DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS.centerAisleGap),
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

function normalizeCoupleName(value, fallback) {
  if (value == null) return fallback;
  return String(value).replace(/\s+/g, ' ').slice(0, 40);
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
