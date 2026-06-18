import { useCallback, useEffect, useState } from 'react';
import {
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

  return {
    workspaceSettings: settings,
    replaceWorkspaceSettings,
    updateFloorPlanSettings,
    updateFloorDesignExportSettings,
  };
}
