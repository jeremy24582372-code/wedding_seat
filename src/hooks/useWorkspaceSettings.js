import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  normalizeCoupleNames,
  normalizeFloorDesignExportSettings,
  normalizeFloorPlanSettings,
} from '../utils/workspaceSettings.js';
import { readEventSettings, writeEventSettings } from '../utils/eventSettings.js';

const EMPTY = {
  key: null,
  eventId: null,
  settings: DEFAULT_WORKSPACE_SETTINGS,
  read: DEFAULT_WORKSPACE_SETTINGS,
  held: false,
};

/** `stored` with the fields that differ between `before` and `after` taken from `after`. */
function applyChangedFields(stored, before, after) {
  return Object.fromEntries(Object.entries(after).map(([section, values]) => [section, {
    ...stored[section],
    ...Object.fromEntries(Object.entries(values).filter(([field, value]) => value !== before[section][field])),
  }]));
}

/**
 * The open activity's settings. They switch in the same render as the activity, so no
 * render pairs one activity's data with another's settings.
 *
 * `readOnly` (a version conflict) keeps changes on screen only; they are dropped for the
 * stored values once the conflict is over.
 */
export function useWorkspaceSettings(event, { readOnly = false } = {}) {
  const eventId = event?.id ?? null;
  // Clearing data and deleting the last activity reuse the default id.
  const key = eventId ? `${eventId}|${event.createdAt ?? ''}` : null;
  const [cache, setCache] = useState(EMPTY);
  let current = cache;

  if (cache.key !== key || (cache.held && !readOnly)) {
    const read = readEventSettings(eventId);
    current = { key, eventId, settings: read, read, held: false };
    setCache(current);
  }

  // What this tab last read or wrote. Only fields that differ from it are written, so
  // another tab's change to a different field of the same activity is left alone.
  const syncedRef = useRef(null);
  useEffect(() => {
    if (current.held) return;
    const before = syncedRef.current?.read === current.read ? syncedRef.current.settings : current.read;
    if (current.settings !== before) {
      writeEventSettings(current.eventId, applyChangedFields(readEventSettings(current.eventId), before, current.settings));
    }
    syncedRef.current = { read: current.read, settings: current.settings };
  }, [current]);

  const update = useCallback((change) => {
    setCache(previous => ({
      ...previous,
      settings: change(previous.settings),
      held: readOnly,
    }));
  }, [readOnly]);

  /** Shows what is stored again, after it was written by something other than this hook. */
  const reloadWorkspaceSettings = useCallback(() => setCache(EMPTY), []);

  const updateSection = useCallback((section, normalize, valueOrUpdater) => {
    update(settings => ({
      ...settings,
      [section]: normalize(typeof valueOrUpdater === 'function'
        ? valueOrUpdater(settings[section])
        : valueOrUpdater),
    }));
  }, [update]);

  const updateFloorPlanSettings = useCallback(
    value => updateSection('floorPlan', normalizeFloorPlanSettings, value),
    [updateSection]
  );
  const updateFloorDesignExportSettings = useCallback(
    value => updateSection('floorDesignExport', normalizeFloorDesignExportSettings, value),
    [updateSection]
  );
  const updateCoupleNames = useCallback(
    value => updateSection('coupleNames', normalizeCoupleNames, value),
    [updateSection]
  );

  return {
    workspaceSettings: current.settings,
    reloadWorkspaceSettings,
    updateFloorPlanSettings,
    updateFloorDesignExportSettings,
    updateCoupleNames,
  };
}
