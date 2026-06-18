const LABEL_OVERRIDE_STORAGE_PREFIX = 'wedding-floor-label-overrides:';

export { LABEL_OVERRIDE_STORAGE_PREFIX };

export function buildFloorDesignLabelOverrideStorageKey(baseLayoutSignature = '') {
  return `${LABEL_OVERRIDE_STORAGE_PREFIX}${hashString(baseLayoutSignature)}`;
}

export function normalizeFloorDesignLabelOverrides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([guestId, point]) =>
        typeof guestId === 'string' &&
        guestId.trim() &&
        point &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.y)
      )
      .map(([guestId, point]) => [
        guestId,
        {
          x: roundPreviewPoint(point.x),
          y: roundPreviewPoint(point.y),
        },
      ])
  );
}

export function readFloorDesignLabelOverrides(storageKey, storage = getBrowserStorage()) {
  try {
    if (!storageKey || !storage?.getItem) return {};
    return normalizeFloorDesignLabelOverrides(JSON.parse(storage.getItem(storageKey) || '{}'));
  } catch {
    return {};
  }
}

export function persistFloorDesignLabelOverrides(storageKey, overrides, storage = getBrowserStorage()) {
  try {
    if (!storageKey || !storage?.setItem) return;
    const normalized = normalizeFloorDesignLabelOverrides(overrides);
    if (Object.keys(normalized).length === 0) {
      storage.removeItem?.(storageKey);
      return;
    }
    storage.setItem(storageKey, JSON.stringify(normalized));
  } catch {
    // Manual label positions are optional; export remains usable without storage.
  }
}

export function readAllFloorDesignLabelOverrides(storage = getBrowserStorage()) {
  try {
    if (!storage?.getItem) return {};

    return listStorageKeys(storage)
      .filter(key => key.startsWith(LABEL_OVERRIDE_STORAGE_PREFIX))
      .reduce((acc, key) => {
        const overrides = readFloorDesignLabelOverrides(key, storage);
        if (Object.keys(overrides).length > 0) acc[key] = overrides;
        return acc;
      }, {});
  } catch {
    return {};
  }
}

export function replaceAllFloorDesignLabelOverrides(overridesByKey, storage = getBrowserStorage()) {
  try {
    if (!storage?.setItem) return;

    listStorageKeys(storage)
      .filter(key => key.startsWith(LABEL_OVERRIDE_STORAGE_PREFIX))
      .forEach(key => storage.removeItem?.(key));

    Object.entries(normalizeFloorDesignLabelOverrideStore(overridesByKey))
      .forEach(([key, overrides]) => {
        storage.setItem(key, JSON.stringify(overrides));
      });
  } catch {
    // Snapshot import should still restore app state if optional local label overrides fail.
  }
}

export function normalizeFloorDesignLabelOverrideStore(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => typeof key === 'string' && key.startsWith(LABEL_OVERRIDE_STORAGE_PREFIX))
      .map(([key, overrides]) => [key, normalizeFloorDesignLabelOverrides(overrides)])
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
