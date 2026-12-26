import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const APP_MODULE_FILES = [
  'src/App.jsx',
  'src/components/AppLoadingShell.jsx',
  'src/components/AppModals.jsx',
  'src/hooks/useOnboardingFlow.js',
  'src/hooks/useBackupFlow.js',
  'src/hooks/useEventActions.js',
  'src/hooks/useSeatInteractions.js',
  'src/hooks/useMobileWorkspaceState.js',
  'src/utils/appConfirmConfigs.js',
];

export const FLOOR_PLAN_MODULE_FILES = [
  'src/components/FloorPlan.jsx',
  'src/components/FloorPlanToolbar.jsx',
  'src/components/FloorPlanLayerPanel.jsx',
  'src/components/FloorPlanVenueElement.jsx',
  'src/hooks/useVenueElementInteractions.js',
];

export function readCombinedSources(files, projectRoot = process.cwd()) {
  return files.map(file => readFileSync(resolve(projectRoot, file), 'utf8')).join('\n');
}

export function readAppSources(projectRoot = process.cwd()) {
  return readCombinedSources(APP_MODULE_FILES, projectRoot);
}

export function readFloorPlanSources(projectRoot = process.cwd()) {
  return readCombinedSources(FLOOR_PLAN_MODULE_FILES, projectRoot);
}
