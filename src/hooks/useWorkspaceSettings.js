import { useCallback, useEffect, useState } from 'react';
import {
  normalizeCoupleNames,
  normalizeFloorDesignExportSettings,
  normalizeFloorPlanSettings,
  normalizeWorkspaceSettings,
  persistWorkspaceSettings,
  readWorkspaceSettings,
} from '../utils/workspaceSettings.js';

export function useWorkspaceSettings() {
  const [settings, setSettings] = useState(() => readWorkspaceSettings());

  useEffect(() => {
    persistWorkspaceSettings(settings);
  }, [settings]);

  const replaceWorkspaceSettings = useCallback((nextSettings) => {
    setSettings(normalizeWorkspaceSettings(nextSettings));
  }, []);

  const updateFloorPlanSettings = useCallback((valueOrUpdater) => {
    setSettings(current => {
      const nextFloorPlan = typeof valueOrUpdater === 'function'
        ? valueOrUpdater(current.floorPlan)
        : valueOrUpdater;
      return {
        ...current,
        floorPlan: normalizeFloorPlanSettings(nextFloorPlan),
      };
    });
  }, []);

  const updateFloorDesignExportSettings = useCallback((valueOrUpdater) => {
    setSettings(current => {
      const nextFloorDesignExport = typeof valueOrUpdater === 'function'
        ? valueOrUpdater(current.floorDesignExport)
        : valueOrUpdater;
      return {
        ...current,
        floorDesignExport: normalizeFloorDesignExportSettings(nextFloorDesignExport),
      };
    });
  }, []);

  const updateCoupleNames = useCallback((valueOrUpdater) => {
    setSettings(current => {
      const nextCoupleNames = typeof valueOrUpdater === 'function'
        ? valueOrUpdater(current.coupleNames)
        : valueOrUpdater;
      return {
        ...current,
        coupleNames: normalizeCoupleNames(nextCoupleNames),
      };
    });
  }, []);

  return {
    workspaceSettings: settings,
    replaceWorkspaceSettings,
    updateFloorPlanSettings,
    updateFloorDesignExportSettings,
    updateCoupleNames,
  };
}
