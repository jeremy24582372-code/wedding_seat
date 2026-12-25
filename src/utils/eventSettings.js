/**
 * Per-activity workspace settings (couple names, canvas, export options) and floor-design
 * position overrides. Both live in localStorage under one prefix per activity; the keys
 * inside that prefix, and therefore the backup format, are the same as the old global ones.
 *
 * Older versions kept one global copy. It is copied into every existing activity once
 * (`migrateEventSettings`) and is never deleted by that migration.
 */
import {
  DEFAULT_WORKSPACE_SETTINGS,
  normalizeWorkspaceSettings,
  WORKSPACE_SETTINGS_STORAGE_KEY,
} from './workspaceSettings.js';
import {
  LABEL_OVERRIDE_STORAGE_PREFIX,
  normalizeFloorDesignLabelOverrideStore,
  readAllFloorDesignLabelOverrides,
  replaceAllFloorDesignLabelOverrides,
} from './floorDesignLabelOverrides.js';
import {
  VENUE_OVERRIDE_STORAGE_PREFIX,
  normalizeFloorDesignVenueOverrideStore,
  readAllFloorDesignVenueOverrides,
  replaceAllFloorDesignVenueOverrides,
} from './floorDesignVenueOverrides.js';
import {
  TABLE_OVERRIDE_STORAGE_PREFIX,
  normalizeFloorDesignTableOverrideStore,
  readAllFloorDesignTableOverrides,
  replaceAllFloorDesignTableOverrides,
} from './floorDesignTableOverrides.js';

export const EVENT_STORAGE_PREFIX = 'wedding-seating-event:';
export const EVENT_SETTINGS_MIGRATION_KEY = 'wedding-seating-event-settings:migrated:v1';
/** What the old global settings showed when the user had not typed names. */
export const LEGACY_COUPLE_NAMES = { groomName: 'Jeremy', brideName: 'Yuri' };

const SETTINGS_NAME = 'workspace-settings:v1';
/** Set once an activity no longer depends on the old global copies. */
const MIGRATED_NAME = 'migrated:v1';
const OVERRIDE_PREFIXES = [
  LABEL_OVERRIDE_STORAGE_PREFIX,
  VENUE_OVERRIDE_STORAGE_PREFIX,
  TABLE_OVERRIDE_STORAGE_PREFIX,
];

const eventPrefix = eventId => `${EVENT_STORAGE_PREFIX}${encodeURIComponent(eventId)}:`;

export const eventSettingsKey = eventId => `${eventPrefix(eventId)}${SETTINGS_NAME}`;

const migratedKey = eventId => `${eventPrefix(eventId)}${MIGRATED_NAME}`;
const isOverrideKey = key => OVERRIDE_PREFIXES.some(prefix => key.startsWith(prefix));

/** True while the migration has not finished and this activity is still waiting for it. */
function awaitsMigration(eventId, storage) {
  return storage.getItem(EVENT_SETTINGS_MIGRATION_KEY) == null
    && storage.getItem(migratedKey(eventId)) == null;
}

/**
 * A Storage-like view holding one activity's keys. Null when it cannot be used.
 *
 * While the activity waits for its migration, the old position overrides show through
 * wherever it has no value of its own. Removing one of those stores an empty value, so
 * that neither the fallback nor the migration brings it back.
 */
export function createEventStorage(eventId, storage = getBrowserStorage()) {
  if (!eventId || !storage) return null;
  const prefix = eventPrefix(eventId);
  const legacyOverrideKeys = () => (awaitsMigration(eventId, storage)
    ? listKeys(storage).filter(isOverrideKey)
    : []);
  const viewKeys = () => Array.from(new Set([
    ...listKeys(storage).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)),
    ...legacyOverrideKeys(),
  ]));

  return {
    getItem(key) {
      const own = storage.getItem(prefix + key);
      if (own != null || !isOverrideKey(key) || !awaitsMigration(eventId, storage)) return own;
      return storage.getItem(key);
    },
    setItem: (key, value) => storage.setItem(prefix + key, value),
    removeItem(key) {
      if (isOverrideKey(key) && awaitsMigration(eventId, storage) && storage.getItem(key) != null) {
        storage.setItem(prefix + key, '{}');
      } else {
        storage.removeItem(prefix + key);
      }
    },
    get length() {
      return viewKeys().length;
    },
    key: index => viewKeys()[index] ?? null,
  };
}

/** The settings an activity shows. Neutral defaults when it has none of its own. */
export function readEventSettings(eventId, storage = getBrowserStorage()) {
  try {
    if (!eventId || !storage) return DEFAULT_WORKSPACE_SETTINGS;
    const own = storage.getItem(eventSettingsKey(eventId));
    if (own != null) return normalizeWorkspaceSettings(parseJson(own));

    // Only reachable while the migration could not finish (storage full or blocked).
    const legacy = storage.getItem(WORKSPACE_SETTINGS_STORAGE_KEY);
    if (legacy != null && awaitsMigration(eventId, storage)) {
      return toLegacyView(parseJson(legacy));
    }
  } catch {
    // Settings are convenience state; the app remains usable without storage.
  }
  return DEFAULT_WORKSPACE_SETTINGS;
}

export function writeEventSettings(eventId, settings, storage = getBrowserStorage()) {
  try {
    if (!eventId || !storage) return false;
    storage.setItem(eventSettingsKey(eventId), JSON.stringify(normalizeWorkspaceSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

/** Everything per-activity, in the shape `writeEventBundle` takes. */
export function readEventBundle(eventId, storage = getBrowserStorage()) {
  const scoped = createEventStorage(eventId, storage);
  return {
    workspaceSettings: readEventSettings(eventId, storage),
    floorDesignOverrides: {
      label: readAllFloorDesignLabelOverrides(scoped),
      venue: readAllFloorDesignVenueOverrides(scoped),
      table: readAllFloorDesignTableOverrides(scoped),
    },
  };
}

export function writeEventBundle(eventId, bundle = {}, storage = getBrowserStorage()) {
  // A new activity never takes over the old global copies.
  try {
    if (eventId) storage?.setItem(migratedKey(eventId), 'true');
  } catch {
    // Storage is full or blocked; the writes below fail the same way.
  }
  writeEventSettings(eventId, bundle.workspaceSettings ?? DEFAULT_WORKSPACE_SETTINGS, storage);
  const scoped = createEventStorage(eventId, storage);
  if (!scoped) return;
  const overrides = bundle.floorDesignOverrides ?? {};
  replaceAllFloorDesignLabelOverrides(overrides.label ?? {}, scoped);
  replaceAllFloorDesignVenueOverrides(overrides.venue ?? {}, scoped);
  replaceAllFloorDesignTableOverrides(overrides.table ?? {}, scoped);
}

/**
 * Writes one activity's bundle completely, or leaves it as it was and throws. Without
 * `workspaceSettings` only the overrides are replaced. Returns a function that puts the
 * previous values back, for when a later step fails.
 */
export function replaceEventBundle(eventId, bundle = {}, storage = getBrowserStorage()) {
  if (!eventId || !storage) throw new Error('瀏覽器目前無法寫入活動設定');
  const prefix = eventPrefix(eventId);
  const previous = listKeys(storage)
    .filter(key => key.startsWith(prefix))
    .map(key => [key, storage.getItem(key)]);
  const undo = () => {
    removeKeys(storage, key => key.startsWith(prefix));
    previous.forEach(([key, value]) => storage.setItem(key, value));
  };

  try {
    const scoped = createEventStorage(eventId, storage);
    if (bundle.workspaceSettings) {
      scoped.setItem(SETTINGS_NAME, JSON.stringify(normalizeWorkspaceSettings(bundle.workspaceSettings)));
    }
    const overrides = bundle.floorDesignOverrides ?? {};
    listKeys(scoped).filter(isOverrideKey).forEach(key => scoped.removeItem(key));
    Object.entries({
      ...normalizeFloorDesignLabelOverrideStore(overrides.label),
      ...normalizeFloorDesignVenueOverrideStore(overrides.venue),
      ...normalizeFloorDesignTableOverrideStore(overrides.table),
    }).forEach(([key, value]) => scoped.setItem(key, JSON.stringify(value)));
  } catch (error) {
    try {
      undo();
    } catch {
      const partial = new Error('寫入活動設定失敗，且無法復原：部分設定可能已經改變，請檢查活動的名稱與匯出設定。', { cause: error });
      partial.partialWrite = true;
      throw partial;
    }
    throw error;
  }
  return undo;
}

/** True when an activity has nothing of its own: default settings and no overrides. */
export function isNeutralEventBundle(bundle) {
  return JSON.stringify(normalizeWorkspaceSettings(bundle?.workspaceSettings))
      === JSON.stringify(DEFAULT_WORKSPACE_SETTINGS)
    && Object.values(bundle?.floorDesignOverrides ?? {}).every(store => Object.keys(store).length === 0);
}

export function removeEventData(eventId, storage = getBrowserStorage()) {
  if (!eventId) return;
  removeKeys(storage, key => key.startsWith(eventPrefix(eventId)));
  // While the migration is unfinished, a reused id (deleting the last activity
  // recreates the default one) must not take over the old global copies.
  try {
    if (storage?.getItem(EVENT_SETTINGS_MIGRATION_KEY) == null) storage?.setItem(migratedKey(eventId), 'true');
  } catch {
    // Storage is full or blocked.
  }
}

/** For "clear all local data" only: this also removes the old global copies. */
export function removeAllEventData(storage = getBrowserStorage()) {
  removeKeys(storage, key => key.startsWith(EVENT_STORAGE_PREFIX)
    || key === WORKSPACE_SETTINGS_STORAGE_KEY
    || OVERRIDE_PREFIXES.some(prefix => key.startsWith(prefix)));
  try {
    storage?.setItem(EVENT_SETTINGS_MIGRATION_KEY, 'true');
  } catch {
    // Without the marker the next load runs the migration again and finds nothing to copy.
  }
}

/**
 * Gives every existing activity its own copy of what it shows today. Safe to run again
 * and after an interruption: an activity is done once its marker exists (written last),
 * and the global marker is set only when all of them are. Values the activity already
 * has, including ones the user changed while this could not finish, are never replaced.
 *
 * A first run by a new user has no old settings and an empty default activity, which
 * keeps the neutral names. `hasContent(event)` covers data whose old settings are gone:
 * those activities showed the old default names, so they keep them.
 */
export async function migrateEventSettings({
  events = [],
  hasContent = async () => false,
  storage = getBrowserStorage(),
} = {}) {
  if (!storage) return { status: 'unavailable' };

  try {
    if (storage.getItem(EVENT_SETTINGS_MIGRATION_KEY) != null) return { status: 'done' };

    const legacyRaw = storage.getItem(WORKSPACE_SETTINGS_STORAGE_KEY);
    const overrideKeys = listKeys(storage).filter(isOverrideKey);
    const hasLegacy = legacyRaw != null || overrideKeys.length > 0;

    for (const event of events) {
      if (storage.getItem(migratedKey(event.id)) != null) continue;
      const settingsKey = eventSettingsKey(event.id);
      const hasSettings = storage.getItem(settingsKey) != null;
      if (!hasLegacy && (hasSettings || !await hasContent(event))) continue;

      overrideKeys.forEach(key => {
        const ownKey = eventPrefix(event.id) + key;
        if (storage.getItem(ownKey) == null) storage.setItem(ownKey, storage.getItem(key));
      });
      if (!hasSettings) storage.setItem(settingsKey, JSON.stringify(toLegacyView(parseJson(legacyRaw))));
      storage.setItem(migratedKey(event.id), 'true');
    }

    storage.setItem(EVENT_SETTINGS_MIGRATION_KEY, 'true');
    return { status: 'migrated' };
  } catch (error) {
    console.warn('[eventSettings] Migration did not finish and will be retried:', error);
    return { status: 'failed', error };
  }
}

function toLegacyView(legacy) {
  const names = legacy?.coupleNames ?? {};
  // An empty saved name was displayed as the old default, so keep showing that.
  const keep = field => (String(names[field] ?? '').trim() ? names[field] : LEGACY_COUPLE_NAMES[field]);
  return normalizeWorkspaceSettings({
    ...legacy,
    coupleNames: { groomName: keep('groomName'), brideName: keep('brideName') },
  });
}

function parseJson(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function listKeys(storage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(Boolean);
}

function removeKeys(storage, matches) {
  try {
    if (!storage) return;
    listKeys(storage).filter(matches).forEach(key => storage.removeItem(key));
  } catch {
    // Nothing more to do when storage is blocked.
  }
}

function getBrowserStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
