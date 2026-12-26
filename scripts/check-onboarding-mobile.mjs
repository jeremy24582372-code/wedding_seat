import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { claimOnboardingIntent } from '../src/utils/onboardingCoordinator.js';
import { readAppSources } from './lib/read-module-sources.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const appSource = readAppSources();
const overlaySource = read('src/components/OnboardingOverlay.jsx');
const overlayCss = read('src/components/OnboardingOverlay.css');
const coordinatorSource = read('src/utils/onboardingCoordinator.js');
const eventManagerSource = read('src/components/EventManager.jsx');
const toolbarSource = read('src/components/Toolbar.jsx');
const mobileOptionsSource = read('src/components/MobileOptionsDialog.jsx');
const mobileWorkspaceSource = read('src/components/MobileWorkspace.jsx');
const floorModalSource = read('src/components/FloorDesignExportModal.jsx');
const useExportSource = read('src/hooks/useExport.js');
const packageSource = read('package.json');
const qaSource = read('scripts/check-qa.mjs');

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], `${message}; missing: ${missing.join(', ')}`);
}

function assertExcludes(source, fragments, message) {
  const present = fragments.filter(fragment => source.includes(fragment));
  assert.deepEqual(present, [], `${message}; present: ${present.join(', ')}`);
}

const stepsStart = overlaySource.indexOf('const TOUR_STEPS = [');
const stepsEnd = overlaySource.indexOf('\n];', stepsStart);
assert.ok(stepsStart >= 0 && stepsEnd > stepsStart, 'TOUR_STEPS must be a static auditable array');
const stepsSource = overlaySource.slice(stepsStart, stepsEnd);
const stepIds = [...stepsSource.matchAll(/^\s+id: '([^']+)'/gm)].map(match => match[1]);
const chapters = [...stepsSource.matchAll(/^\s+chapter: (\d),$/gm)].map(match => Number(match[1]));

assert.deepEqual(stepIds, [
  'newlywed-setting',
  'activity-management',
  'activity-management-create',
  'activity-management-dialog',
  'main-menu',
  'seat-map',
  'import-example',
  'export-menu-png',
  'floor-design-png',
  'floor-preview-generate',
  'floor-preview-download',
  'floor-preview-close',
  'backup-warning',
  'export-menu-backup',
  'portable-snapshot-export',
], 'Safari onboarding must keep the approved 15-step order');
assert.deepEqual(chapters, [1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4], 'Steps must map to the approved four chapters');
assertIncludes(overlaySource, [
  'new Set([0, 4, 7, 12])',
  '第 {step.chapter} 章・{step.chapterTitle}',
  '建立活動',
  '熟悉工作區',
  '輸出桌次圖',
  '保護資料',
  '展開活動管理',
  '進入座位圖',
  '匯入範例',
  '開啟匯出',
  '產生預覽',
  '下載 PNG',
  '完成引導',
  '結束引導',
], 'Coach copy must expose chapter progress, contextual actions, and a permanent exit');

assertExcludes(overlaySource, [
  'TARGET_MISSING_SKIP_MS',
  'simulateClickOnNext',
  'simulateClickOnPrev',
  'advanceDelay',
  'setInterval(',
  '找不到目標時會自動前往下一步',
], 'Onboarding must not use legacy polling, simulated targets, or automatic skipping');
assert.doesNotMatch(overlaySource, /\.\s*click\s*\(/, 'OnboardingOverlay must not dispatch DOM click()');

assertIncludes(overlaySource, [
  'TARGET_READY_TIMEOUT_MS = 5_000',
  'querySelectorAll',
  'element.isConnected',
  "current.matches('[inert]')",
  "current.getAttribute('aria-hidden') === 'true'",
  'window.getComputedStyle',
  "style.display === 'none'",
  "style.visibility === 'hidden'",
  'rect.width <= 0 || rect.height <= 0',
  'intersectionArea(rect, viewport) > 0',
  'MutationObserver',
  'ResizeObserver',
  'startMissingTimer',
  'const targetWasResolved = Boolean(resolvedElement)',
  "setTargetState('finding')",
  '!resolveVisibleTourElement(activeStep.target, getVisibleViewportBounds())',
  '這個步驟目前無法顯示',
  '>重試</button>',
], 'Target resolution must reject hidden/inert/offscreen candidates, re-arm when a target disappears, and offer retry after five seconds');

assertIncludes(coordinatorSource, [
  'OnboardingIntent',
  'OnboardingResult',
  'runId',
  'commandId',
  'stepId',
  "'prepare' | 'execute' | 'reverse' | 'cancel'",
  "'ready' | 'success' | 'error' | 'cancelled'",
  'const commandKey = \`${intent.runId}:${intent.commandId}\`',
  'handledCommandIds.has(commandKey)',
  'handledCommandIds.add(commandKey)',
], 'Coordinator utilities must document the contract and dedupe commands by run plus command ID');
const handledCommands = new Set();
assert.equal(
  claimOnboardingIntent({ runId: 1, commandId: 1 }, handledCommands),
  true,
  'The first command in a run must be accepted'
);
assert.equal(
  claimOnboardingIntent({ runId: 1, commandId: 1 }, handledCommands),
  false,
  'The same command in the same run must be rejected'
);
assert.equal(
  claimOnboardingIntent({ runId: 2, commandId: 1 }, handledCommands),
  true,
  'Restarting onboarding must accept a reused command ID from a new run'
);

assertIncludes(appSource, [
  'prepareOnboardingStep',
  'executeOnboardingStep',
  'reverseOnboardingStep',
  'reportOnboardingResult',
  'result.runId !== onboardingRunIdRef.current',
  'claimOnboardingIntent(intent, onboardingHandledCommandIdsRef.current)',
  'onPortableSnapshotExported: handlePortableSnapshotExported',
  "reportOnboardingResult(createOnboardingResult(pendingIntent, 'success'))",
], 'App must be the single coordinator, ignore stale runs, dedupe commands, and complete backup from the existing callback');

for (const [label, source] of [
  ['EventManager', eventManagerSource],
  ['MobileOptionsDialog', mobileOptionsSource],
  ['FloorDesignExportModal', floorModalSource],
]) {
  assert.ok(source.includes('data-onboarding-coach-host'), `${label} must provide a coach host`);
}
assertIncludes(overlaySource, [
  'createPortal',
  'role="region"',
  'aria-live="polite"',
  "window.addEventListener('keydown', handleEscape, true)",
  "window.removeEventListener('keydown', handleEscape, true)",
  'role="dialog"',
  'aria-modal="true"',
  'data-mobile-modal="true"',
], 'Coach must portal into modal focus scopes, use one polite announcement, and capture Escape');
assert.equal((overlaySource.match(/aria-live="polite"/g) ?? []).length, 1, 'Coach must expose one polite live region');
assert.doesNotMatch(
  overlaySource,
  /aria-live="polite"[\s\S]{0,160}activeStep\.title/,
  'The polite progress announcement must not repeat the separately focused title'
);
assertIncludes(appSource, [
  'returnTarget.isConnected',
  'returnTarget.getClientRects().length > 0',
  ".app-shell__title, .app-shell__main h2, main, [role=\"main\"]",
], 'Exit must restore the trigger or a visible page landmark');

assertIncludes(overlayCss, [
  '@media (width <= 760px)',
  '(760px < width <= 1024px) and (height <= 500px) and (orientation: landscape) and (pointer: coarse)',
  '--onboarding-viewport-height',
  'env(safe-area-inset-top)',
  'env(safe-area-inset-right)',
  'env(safe-area-inset-bottom)',
  'env(safe-area-inset-left)',
  '--onboarding-coach-height',
  'background: var(--color-bg-card)',
  'min-height: 44px',
  'gap: 8px',
  'font-size: 16px',
  'touch-action: manipulation',
  'overscroll-behavior: contain',
  'position: sticky',
  '@media (prefers-reduced-motion: reduce)',
  'grid-template-rows: auto auto minmax(0, 1fr) auto auto',
  '.event-manager__dialog-panel:has(> [data-onboarding-coach-host]:not(:empty))',
  'max-height: calc(var(--mobile-visual-viewport-height, 100dvh) - 48px)',
], 'Coach CSS must satisfy viewport, safe-area, touch, scrolling, dock, desktop modal height, and reduced-motion contracts');
assertExcludes(`${overlaySource}\n${overlayCss}`, [
  'maskStyles(',
  '.onboarding-overlay__mask',
  'backdrop-filter',
], 'Onboarding must not render a dim mask or translucent blur surface');

assertIncludes(appSource, [
  'preserveCoupleNames: true',
  'coupleNames: { ...workspaceSettings.coupleNames }',
  'workspaceBundle: { workspaceSettings: nextWorkspaceSettings }',
  'workspaceSettings: nextWorkspaceSettings',
], 'Tour example import must preserve the first-step couple names through the existing settings path');
assertIncludes(useExportSource, [
  "{ status: 'cancelled' }",
  "{ status: 'success', exportedAt: snapshot.exportedAt, encrypted: false }",
  "{ status: 'success', exportedAt: snapshot.exportedAt, encrypted: true }",
  "{ status: 'error', error }",
], 'Portable snapshot export must expose success/cancel/error without changing the snapshot format');
assertIncludes(eventManagerSource, [
  'activity-management-dialog-name',
  'data-tour-action="activity-management-dialog-submit"',
  'claimOnboardingIntent',
  'if (!createDialogOpen)',
  '活動表單已關閉，請重新開啟後再試',
], 'Activity creation must highlight the name field, use single-command intent handling, and refuse execution after the form closes');
assertIncludes(toolbarSource, ['openExport', 'claimOnboardingIntent'], 'Toolbar export opening must be idempotent and single-command');
assertIncludes(mobileWorkspaceSource, [
  'suppressed = false',
  'hidden={suppressed}',
  'inert={suppressed}',
], 'Mobile workspace dock must become hidden and inert during the seating tour');
assert.equal(
  /data-tour="floor-preview-generate"\s+hidden=\{compactFlow\}/.test(floorModalSource),
  false,
  'A hidden desktop preview button must never own the active tour target'
);
assertIncludes(floorModalSource, [
  '{!compactFlow ? (',
  'return handleDownloadExport()',
  "return { status: 'success' }",
], 'Floor preview must expose one visible generate target and report success after download dispatch');

assertIncludes(packageSource, ['"check:onboarding-mobile": "node scripts/check-onboarding-mobile.mjs"'], 'package.json must expose the focused gate');
assertIncludes(qaSource, ["['Onboarding Safari mobile', 'scripts/check-onboarding-mobile.mjs']"], 'The full QA command must execute the focused gate');

console.log('Onboarding Safari mobile source gate passed.');
