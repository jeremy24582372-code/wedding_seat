// Table capacity model. Existing activities migrate to 10-seat round tables,
// while post-MVP table settings may use 2-16 seats per table.
export const MIN_TABLE_CAPACITY = 2;
export const DEFAULT_TABLE_CAPACITY = 10;
export const MAX_TABLE_CAPACITY = 16;

// Backward-compatible name used across older utilities.
export const MAX_SEATS = MAX_TABLE_CAPACITY;

// Default number of tables to create on first load
export const DEFAULT_TABLE_COUNT = 10;

// Guest category definitions with CSS token references
export const CATEGORIES = [
  { id: '新郎親友', label: '新郎親友', token: '--color-cat-groom' },
  { id: '新娘親友', label: '新娘親友', token: '--color-cat-bride' },
  { id: '共同朋友', label: '共同朋友', token: '--color-cat-mutual' },
  { id: '同事',     label: '同事',     token: '--color-cat-colleague' },
  { id: '其他',     label: '其他',     token: '--color-cat-other' },
];

export const DEFAULT_CATEGORY = '其他';

export const TABLE_TYPES = [
  { id: 'round', label: '圓桌' },
  { id: 'long', label: '長桌' },
  { id: 'square', label: '方桌' },
  { id: 'oval', label: '橢圓桌' },
  { id: 'head', label: '主桌' },
  { id: 'custom', label: '自訂桌' },
];

export const VENUE_ELEMENT_TYPES = [
  { id: 'rectangle', label: '方形' },
  { id: 'pillar', label: '圓形' },
  { id: 'custom-shape', label: '自訂形' },
];

export const VENUE_CUSTOM_SHAPE_POINTS = [
  { x: 10, y: 20 },
  { x: 54, y: 4 },
  { x: 92, y: 28 },
  { x: 82, y: 86 },
  { x: 24, y: 96 },
  { x: 4, y: 58 },
];

export const TABLE_TYPE_IDS = new Set(TABLE_TYPES.map(type => type.id));
export const DEFAULT_TABLE_TYPE = 'round';

export function normalizeTableCapacity(value, fallback = DEFAULT_TABLE_CAPACITY) {
  const fallbackValue = Number.isInteger(fallback)
    ? Math.min(MAX_TABLE_CAPACITY, Math.max(MIN_TABLE_CAPACITY, fallback))
    : DEFAULT_TABLE_CAPACITY;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallbackValue;
  return Math.min(MAX_TABLE_CAPACITY, Math.max(MIN_TABLE_CAPACITY, Math.floor(parsed)));
}

export function normalizeTableType(value) {
  const normalized = String(value ?? '').trim();
  return TABLE_TYPE_IDS.has(normalized) ? normalized : DEFAULT_TABLE_TYPE;
}

export function isRotatableTableType(value) {
  return normalizeTableType(value) !== 'round';
}

export function normalizeTableRotation(value, tableType = DEFAULT_TABLE_TYPE) {
  if (!isRotatableTableType(tableType)) return 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return ((Math.round(parsed) % 360) + 360) % 360;
}

export function isLegacyStageVenueElement(element) {
  const rawType = String(element?.type ?? '').trim();
  const label = String(element?.label ?? '').trim();
  if (rawType !== 'stage' || label !== '舞台') return false;

  return ['x', 'y', 'width', 'height'].every(key => {
    const value = element?.[key];
    return value === undefined || value === null || value === '' || !Number.isFinite(Number(value));
  });
}

export function getTableTypeLabel(value) {
  return TABLE_TYPES.find(type => type.id === normalizeTableType(value))?.label ?? '圓桌';
}

const CATEGORY_ALIASES = {
  男方親友: '新郎親友',
  女方親友: '新娘親友',
};

const BUILTIN_CATEGORY_VISUALS = {
  新郎親友: {
    color: 'var(--color-cat-groom)',
    background: 'var(--color-cat-groom-bg)',
    printColor: '#6b5ce7',
    floorBorder: '#6b5ce7',
    floorBackground: 'rgba(107,92,231,0.18)',
    icon: '♚',
  },
  新娘親友: {
    color: 'var(--color-cat-bride)',
    background: 'var(--color-cat-bride-bg)',
    printColor: '#d9567a',
    floorBorder: '#c2255c',
    floorBackground: 'rgba(194,37,92,0.18)',
    icon: '♛',
  },
  共同朋友: {
    color: 'var(--color-cat-mutual)',
    background: 'var(--color-cat-mutual-bg)',
    printColor: '#3aaa6e',
    floorBorder: '#2f9e44',
    floorBackground: 'rgba(47,158,68,0.18)',
    icon: '♥',
  },
  同事: {
    color: 'var(--color-cat-colleague)',
    background: 'var(--color-cat-colleague-bg)',
    printColor: '#c49a2a',
    floorBorder: '#c49a2a',
    floorBackground: 'rgba(196,154,42,0.18)',
    icon: '✦',
  },
  其他: {
    color: 'var(--color-cat-other)',
    background: 'var(--color-cat-other-bg)',
    printColor: '#888888',
    floorBorder: '#777777',
    floorBackground: 'rgba(100,100,100,0.10)',
    icon: '◆',
  },
};

const CUSTOM_CATEGORY_VISUALS = [
  { printColor: '#1f7a8c', floorBorder: '#1f7a8c', floorBackground: 'rgba(31,122,140,0.18)', icon: '◇' },
  { printColor: '#8a5a00', floorBorder: '#8a5a00', floorBackground: 'rgba(138,90,0,0.18)', icon: '◇' },
  { printColor: '#7b3f98', floorBorder: '#7b3f98', floorBackground: 'rgba(123,63,152,0.18)', icon: '◇' },
  { printColor: '#b44b32', floorBorder: '#b44b32', floorBackground: 'rgba(180,75,50,0.18)', icon: '◇' },
  { printColor: '#2f6f4e', floorBorder: '#2f6f4e', floorBackground: 'rgba(47,111,78,0.18)', icon: '◇' },
  { printColor: '#546a7b', floorBorder: '#546a7b', floorBackground: 'rgba(84,106,123,0.18)', icon: '◇' },
];

export function normalizeCategory(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return DEFAULT_CATEGORY;
  return CATEGORY_ALIASES[raw] ?? raw;
}

export function isBuiltinCategory(category) {
  return CATEGORIES.some(cat => cat.id === normalizeCategory(category));
}

function hashCategory(category) {
  let hash = 0;
  const normalized = normalizeCategory(category);
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) - hash + normalized.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getCategoryVisual(category) {
  const normalized = normalizeCategory(category);
  const builtin = BUILTIN_CATEGORY_VISUALS[normalized];
  if (builtin) {
    return {
      id: normalized,
      label: normalized,
      isBuiltin: true,
      ...builtin,
    };
  }

  const fallback = CUSTOM_CATEGORY_VISUALS[hashCategory(normalized) % CUSTOM_CATEGORY_VISUALS.length];
  return {
    id: normalized,
    label: normalized,
    isBuiltin: false,
    color: fallback.printColor,
    background: fallback.floorBackground,
    ...fallback,
  };
}

export function buildCategoryOptions(guests = []) {
  const builtinIds = new Set(CATEGORIES.map(cat => cat.id));
  const customCategories = Array.from(new Set(
    guests
      .map(g => normalizeCategory(g?.category))
      .filter(cat => cat && !builtinIds.has(cat))
  )).sort((a, b) => a.localeCompare(b, 'zh-Hant'));

  return [
    ...CATEGORIES,
    ...customCategories.map(cat => ({ id: cat, label: cat, custom: true })),
  ];
}

// Debounce delay for auto-save (ms)
export const AUTOSAVE_DEBOUNCE_MS = 500;

// Floor-plan canvas dimensions (px)
export const DEFAULT_CANVAS_WIDTH  = 1850;
export const DEFAULT_CANVAS_HEIGHT = 2400;
export const MIN_CANVAS_SIZE = 800;
export const MAX_CANVAS_SIZE = 6000;

export const MIN_VENUE_ELEMENT_WIDTH = 48;
export const MIN_VENUE_ELEMENT_HEIGHT = 32;
export const MAX_VENUE_ELEMENT_WIDTH = MAX_CANVAS_SIZE;
export const MAX_VENUE_ELEMENT_HEIGHT = MAX_CANVAS_SIZE;

// Backward-compatible aliases — existing code imports these.
// New code should read dynamic values from floorPlanSettings instead.
export const CANVAS_WIDTH  = DEFAULT_CANVAS_WIDTH;
export const CANVAS_HEIGHT = DEFAULT_CANVAS_HEIGHT;

export const MIN_VENUE_LABEL_FONT_SIZE = 10;
export const DEFAULT_VENUE_LABEL_FONT_SIZE = 14;
export const MAX_VENUE_LABEL_FONT_SIZE = 36;

export function normalizeVenueLabelFontSize(value, fallback = DEFAULT_VENUE_LABEL_FONT_SIZE) {
  const fallbackValue = Math.min(
    MAX_VENUE_LABEL_FONT_SIZE,
    Math.max(MIN_VENUE_LABEL_FONT_SIZE, Math.round(Number(fallback) || DEFAULT_VENUE_LABEL_FONT_SIZE))
  );
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallbackValue;
  return Math.min(MAX_VENUE_LABEL_FONT_SIZE, Math.max(MIN_VENUE_LABEL_FONT_SIZE, Math.round(parsed)));
}

/**
 * Preset canvas sizes for common wedding venue print scenarios.
 * Each entry specifies dimensions, a label, and an approximate
 * comfortable table count (based on ~340×370 px per table).
 */
export const CANVAS_PRESETS = [
  { id: 'a3',        label: 'A3 桌上型',      width: 1500, height: 2120, description: '≈15 桌・報到桌查閱' },
  { id: '60x90',     label: '60×90 迎賓板',   width: 1850, height: 2400, description: '≈20 桌・台灣最常見' },
  { id: 'a1',        label: 'A1 大型海報',     width: 2400, height: 3400, description: '≈35 桌・大型宴會廳' },
  { id: '16:9',      label: '16:9 螢幕投影',   width: 2560, height: 1440, description: '≈15 桌・LED / 投影' },
  { id: 'square',    label: '正方形',          width: 2400, height: 2400, description: '≈25 桌・特殊看板' },
];

/**
 * Compute default table position for index i.
 * Lays out tables in a 5-column × 6-row portrait grid.
 */
export function defaultTablePosition(index) {
  const col = index % 5;
  const row = Math.floor(index / 5);
  return {
    x: 80 + col * 340,
    y: 80 + row * 370,
  };
}
