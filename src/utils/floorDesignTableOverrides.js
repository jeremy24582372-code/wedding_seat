const TABLE_OVERRIDE_STORAGE_PREFIX = 'wedding-floor-table-overrides:';

export { TABLE_OVERRIDE_STORAGE_PREFIX };

export function buildFloorDesignTableOverrideStorageKey(baseLayoutSignature = '') {
  return `${TABLE_OVERRIDE_STORAGE_PREFIX}${hashString(baseLayoutSignature)}`;
}

export function normalizeFloorDesignTableOverrides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([tableId, point]) =>
        typeof tableId === 'string' &&
        tableId.trim() &&
        point &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.y)
      )
      .map(([tableId, point]) => [
        tableId,
        {
          x: roundPreviewPoint(point.x),
          y: roundPreviewPoint(point.y),
        },
      ])
  );
}

export function readFloorDesignTableOverrides(storageKey, storage = getBrowserStorage()) {
  try {
    if (!storageKey || !storage?.getItem) return {};
    return normalizeFloorDesignTableOverrides(JSON.parse(storage.getItem(storageKey) || '{}'));
  } catch {
    return {};
  }
}

export function persistFloorDesignTableOverrides(storageKey, overrides, storage = getBrowserStorage()) {
  try {
    if (!storageKey || !storage?.setItem) return;
    const normalized = normalizeFloorDesignTableOverrides(overrides);
    if (Object.keys(normalized).length === 0) {
      storage.removeItem?.(storageKey);
      return;
    }
    storage.setItem(storageKey, JSON.stringify(normalized));
  } catch {
    // Manual table positions are optional; export remains usable without storage.
  }
}

export function readAllFloorDesignTableOverrides(storage = getBrowserStorage()) {
  try {
    if (!storage?.getItem) return {};

    return listStorageKeys(storage)
      .filter(key => key.startsWith(TABLE_OVERRIDE_STORAGE_PREFIX))
      .reduce((acc, key) => {
        const overrides = readFloorDesignTableOverrides(key, storage);
        if (Object.keys(overrides).length > 0) acc[key] = overrides;
        return acc;
      }, {});
  } catch {
    return {};
  }
}

export function replaceAllFloorDesignTableOverrides(overridesByKey, storage = getBrowserStorage()) {
  try {
    if (!storage?.setItem) return;

    listStorageKeys(storage)
      .filter(key => key.startsWith(TABLE_OVERRIDE_STORAGE_PREFIX))
      .forEach(key => storage.removeItem?.(key));

    Object.entries(normalizeFloorDesignTableOverrideStore(overridesByKey))
      .forEach(([key, overrides]) => {
        storage.setItem(key, JSON.stringify(overrides));
      });
  } catch {
    // Snapshot import should still restore app state if optional local table overrides fail.
  }
}

export function normalizeFloorDesignTableOverrideStore(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => typeof key === 'string' && key.startsWith(TABLE_OVERRIDE_STORAGE_PREFIX))
      .map(([key, overrides]) => [key, normalizeFloorDesignTableOverrides(overrides)])
      .filter(([, overrides]) => Object.keys(overrides).length > 0)
  );
}

function listStorageKeys(storage) {
  if (!storage) return [];

  if (typeof storage.length === 'number' && typeof storage.key === 'function') {
    return Array.from({ length: storage.length }, (_, index) => storage.key(index))
      .filter(Boolean);
  }

  if (storage.store && typeof storage.store === 'object') {
    return Object.keys(storage.store);
  }

  return Object.keys(storage)
    .filter(key => typeof storage[key] === 'string');
}

function getBrowserStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function hashString(value) {
  let hash = 5381;
  const text = String(value ?? '');

  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }

  return hash.toString(36);
}

function roundPreviewPoint(value) {
  return Math.round(Number(value ?? 0) * 1000) / 1000;
}
