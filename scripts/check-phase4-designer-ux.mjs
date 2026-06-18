import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function assertIncludes(source, needles, message) {
  const missing = needles.filter(needle => !source.includes(needle));
  assert.deepEqual(missing, [], message);
}

const appSource = read('../src/App.jsx');
const useExportSource = read('../src/hooks/useExport.js');
const lockedMovesSource = read('../src/hooks/useLockedSeatMoves.js');
const toolbarSource = read('../src/components/Toolbar.jsx');
const dashboardHomeSource = read('../src/components/DashboardHome.jsx');
const confirmDialogSource = read('../src/components/ConfirmDialog.jsx');
const confirmDialogCss = read('../src/components/ConfirmDialog.css');
const floorModalSource = read('../src/components/FloorDesignExportModal.jsx');
const floorModalCss = read('../src/components/FloorDesignExportModal.css');
const workspaceSettingsSource = read('../src/utils/workspaceSettings.js');
const appShellSource = read('../src/components/AppShell.jsx');
const appShellCss = read('../src/components/AppShell.css');
const errorBoundarySource = read('../src/components/ErrorBoundary.jsx');
const appCss = read('../src/App.css');

assert.equal(
  /window\.confirm\s*\(/.test(`${useExportSource}\n${lockedMovesSource}`),
  false,
  'Phase 4 confirm UX must not use blocking window.confirm in export or locked-seat override flows'
);

assertIncludes(useExportSource, [
  'requestConfirm',
  'confirmFloorDesignWarnings',
  'buildFloorDesignWarningConfirm',
  '返回調整',
  '仍要匯出',
  'source-position',
  'aligned-grid',
], 'useExport must route floor warning guard through React confirm config with source/aligned copy');

assertIncludes(lockedMovesSource, [
  'requestConfirm',
  '鎖定座位覆蓋',
  '保留鎖定',
  '仍要移動',
], 'Locked seat override must use the shared non-blocking confirm dialog copy');

assertIncludes(confirmDialogSource, [
  'role="dialog"',
  'aria-modal="true"',
  "event.key === 'Escape'",
  'cancelRef.current?.focus()',
], 'ConfirmDialog must be keyboard-operable and focus the safe action first');
assertIncludes(confirmDialogCss, [
  '.confirm-dialog',
  '.confirm-dialog__metrics',
  '.confirm-dialog__confirm-warning',
], 'ConfirmDialog styles must include modal, metrics, and warning confirm states');

assertIncludes(appSource, [
  'useConfirmDialog',
  'requestConfirm',
  'confirmConfig',
  '<ConfirmDialog',
], 'App must mount the shared confirm dialog for floor export warnings and locked-seat overrides');
assertIncludes(appSource, [
  'exportFloorDesignPrompt',
  'onExportFloorDesignPrompt={exportFloorDesignPrompt}',
], 'AI prompt action must call the direct copy export callback from App');
assertIncludes(appSource, [
  'parsePortableSnapshot',
  'normalizePortableSnapshot',
  'replaceAllFloorDesignLabelOverrides',
  '匯入完整備份',
  '覆蓋並匯入',
  '實際座位數',
  'Firebase',
], 'App must route portable snapshot import through shared confirmation with migration metrics');
assert.equal(
  appSource.includes("setFloorExportMode('prompt')"),
  false,
  'AI prompt action must not open FloorDesignExportModal preview mode'
);

assertIncludes(toolbarSource, [
  'onExportPortableSnapshot',
  'onImportPortableSnapshot',
  '完整備份快照',
  '匯入完整快照',
], 'Toolbar export menu must expose complete portable snapshot export and import actions');
assertIncludes(dashboardHomeSource, [
  'onExportPortableSnapshot',
  'onImportPortableSnapshot',
  '完整備份快照',
  '搬移到其他電腦使用',
  '匯入完整快照',
  '還原資料與畫布設定',
], 'Dashboard quick actions must expose portable snapshot migration actions in Traditional Chinese');

assertIncludes(floorModalSource, [
  'floor-export-modal__risk',
  'floor-export-modal__mode',
  'layoutMode',
  'DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS',
  'normalizeFloorDesignExportSettings',
  '保留原有桌距',
  '依據設定調整',
  '返回調整',
  '仍要',
  'source-position',
  'aligned-grid',
], 'FloorDesignExportModal must expose explicit layout modes and keep warning risk decisions for visual exports');
assertIncludes(workspaceSettingsSource, [
  "layoutMode: 'aligned-grid'",
  'horizontal: 31',
  'vertical: 16',
  'guestNameFontScale: 1.4',
  'showTableOccupancy: true',
  'zoom: 0.85',
  'snapEnabled: true',
  'guidesEnabled: true',
  'tablesLocked: false',
], 'Workspace settings must own the portable floor plan and design export defaults');
assert.equal(
  floorModalSource.includes('buildFloorDesignPromptExport'),
  false,
  'FloorDesignExportModal must not download or preview AI prompt text'
);
assertIncludes(floorModalCss, [
  '.floor-export-modal__mode',
  '.floor-export-modal__mode-option',
  '.floor-export-modal__mode-option.is-selected',
  'appearance: none',
  '.floor-export-modal__mode-option input::before',
  '.floor-export-modal__mode-option input:checked::before',
  '.floor-export-modal__risk',
  '.floor-export-modal__risk-metrics',
  '.floor-export-modal__risk-list',
], 'FloorDesignExportModal CSS must style mode selection, risk summary, and warning metrics');

assertIncludes(useExportSource, [
  'copyTextToClipboard',
  'navigator.clipboard?.writeText',
  "document.execCommand('copy')",
  'AI 生圖提示詞已複製到剪貼簿',
], 'useExport must copy the full AI prompt text directly instead of downloading a prompt file');
assertIncludes(useExportSource, [
  'buildPortableSnapshot',
  'buildPortableSnapshotFileName',
  '完整備份快照已匯出',
], 'useExport must provide a dedicated restore-grade portable snapshot export callback');
{
  const promptCallback = useExportSource.match(
    /const exportFloorDesignPrompt = useCallback\([\s\S]*?\n  \}, \[[^\]]*\]\);/
  )?.[0] ?? '';
  assert.ok(promptCallback, 'exportFloorDesignPrompt callback must exist for prompt UX contract checks');
  assert.equal(
    /confirmFloorDesignWarnings|requestConfirm|warn/i.test(promptCallback),
    false,
    'AI prompt text generation must not show visual export warning confirmation'
  );
}

assertIncludes(appShellSource, [
  'saveFailure',
  'onRetrySave',
  'onDismissSaveFailure',
  'Firebase 儲存失敗',
  '重試儲存',
], 'AppShell must expose the Phase 4 Firebase save failure visual spec');
assertIncludes(appShellCss, [
  '.app-shell__save-alert',
  '.app-shell__save-alert-actions',
], 'AppShell CSS must style persistent save failure state');

assertIncludes(errorBoundarySource, [
  'handleReset',
  '重試畫面',
  '重新整理',
], 'ErrorBoundary must offer reset and reload recovery actions');
assert.equal(
  /⚠|🔄/.test(errorBoundarySource),
  false,
  'ErrorBoundary should not use emoji UI icons'
);
assertIncludes(appCss, [
  '.error-boundary__icon::before',
  '.error-boundary__actions',
  'color-mix(in oklch, var(--color-danger)',
], 'ErrorBoundary CSS must use token-based visual states and action layout');

console.log('Phase 4 designer UX smoke passed.');
