import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const eslintCli = fileURLToPath(new URL('../node_modules/eslint/bin/eslint.js', import.meta.url));
const viteCli = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const nodeGates = [
  ['Phase 1 data integrity', 'scripts/check-phase1-data-integrity.mjs'],
  ['Phase 1 Local-first persistence', 'scripts/check-phase1-local-persistence.mjs'],
  ['Local save safety', 'scripts/check-local-save-safety.mjs'],
  ['Backup safety', 'scripts/check-backup-safety.mjs'],
  ['Per-activity settings', 'scripts/check-event-settings.mjs'],
  ['Phase 2 entry UX', 'scripts/check-phase2-entry-ux.mjs'],
  ['Phase 3 multi-activity events', 'scripts/check-phase3-events.mjs'],
  ['Phase 4 activity backup', 'scripts/check-phase4-activity-backup.mjs'],
  ['Phase 5 desktop UX', 'scripts/check-phase5-desktop-ux.mjs'],
  ['Mobile seating workspace', 'scripts/check-mobile-workspace.mjs'],
  ['Mobile import guests presentation', 'scripts/check-mobile-import-guests.mjs'],
  ['Mobile floor export UI', 'scripts/check-mobile-floor-export.mjs'],
  ['Guest dashboard mobile', 'scripts/check-guest-dashboard-mobile.mjs'],
  ['Group manager mobile', 'scripts/check-group-manager-mobile.mjs'],
  ['Overview Safari mobile', 'scripts/check-overview-mobile.mjs'],
  ['Onboarding Safari mobile', 'scripts/check-onboarding-mobile.mjs'],
  ['Donate Safari mobile', 'scripts/check-donate-mobile.mjs'],
  ['Phase 6 conflicts', 'scripts/check-phase6-conflicts.mjs'],
  ['Phase 8 Cloudflare Pages', 'scripts/check-phase8-cloudflare-pages.mjs'],
  ['Phase 9 Donate spike', 'scripts/check-phase9-donate-spike.mjs'],
  ['Phase 10 public final QA', 'scripts/check-phase10-public-final.mjs'],
  ['Phase 3 auto-seat and groups', 'scripts/check-phase3-auto-seat-groups.mjs'],
  ['Phase 4 export contract', 'scripts/check-phase4-export-contract.mjs'],
  ['Phase 4 designer UX', 'scripts/check-phase4-designer-ux.mjs'],
  ['Taste UI review improvement', 'scripts/check-taste-ui-gate.mjs'],
  ['Table geometry visual sync', 'scripts/check-table-geometry.mjs'],
  ['TableZone perf and memo', 'scripts/check-table-perf-memo.mjs'],
  ['Custom table shape editor', 'scripts/check-custom-table-shape.mjs'],
  ['Portable snapshot import/export', 'scripts/check-portable-snapshot.mjs'],
  ['Phase 5 drag and drop', 'scripts/check-phase5-dnd-refactor.mjs'],
  ['Unassigned guest card drag', 'scripts/check-unassigned-guest-card-drag.mjs'],
  ['Canvas undo/redo', 'scripts/check-canvas-undo-redo.mjs'],
  ['Canvas glitches', 'scripts/check-canvas-glitches.mjs'],
  ['Canvas layer order', 'scripts/check-canvas-layer-order.mjs'],
  ['Phase 5 import concurrency', 'scripts/check-phase0-import-party.mjs'],
  ['Import preserves seating', 'scripts/check-import-preserves-seating.mjs'],
  ['Import preview and formats', 'scripts/check-import-preview.mjs'],
  ['Venue outputs', 'scripts/check-venue-outputs.mjs'],
  ['Find and batch', 'scripts/check-find-and-batch.mjs'],
  ['Accessibility', 'scripts/check-accessibility.mjs'],
  ['Site metadata', 'scripts/check-site-metadata.mjs'],
  ['Offline Service Worker', 'scripts/check-offline-sw.mjs'],
  ['State JSON round-trip', 'scripts/check-phase0-state-json.mjs'],
  ['Floor design layout', 'scripts/check-floor-design-layout.mjs'],
  ['Floor design export', 'scripts/check-floor-design-export.mjs'],
  ['Floor export self-contained', 'scripts/check-floor-export-self-contained.mjs'],
  ['Floor PDF layout', 'scripts/check-wedding-floor-pdf-layout.mjs'],
  ['Floor PDF renderer', 'scripts/check-wedding-floor-print-renderer.mjs'],
];
const failures = [];

function runGate(label, command, args) {
  console.log(`\n=== ${label} ===`);
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    stdio: 'inherit',
  });

  if (result.error) {
    failures.push(`${label}: ${result.error.message}`);
    return;
  }
  if (result.status !== 0) {
    failures.push(`${label}: exited with ${result.status ?? 'unknown status'}`);
  }
}

const registeredScripts = new Set(nodeGates.map(([, script]) => script));
const discoveredCheckScripts = readdirSync(fileURLToPath(new URL('.', import.meta.url)))
  .filter(name => /^check-.*\.mjs$/.test(name) && name !== 'check-qa.mjs')
  .map(name => `scripts/${name}`)
  .sort();
const unregisteredScripts = discoveredCheckScripts.filter(script => !registeredScripts.has(script));
if (unregisteredScripts.length > 0) {
  failures.push(`Unregistered QA scripts found in scripts/: ${unregisteredScripts.join(', ')}`);
}

for (const [label, script] of nodeGates) {
  runGate(label, process.execPath, [script]);
}
runGate('Lint', process.execPath, [eslintCli, '.']);
runGate('Production build', process.execPath, [viteCli, 'build']);

if (failures.length > 0) {
  console.error('\nQA gate failed:');
  failures.forEach(failure => console.error(`- ${failure}`));
  process.exitCode = 1;
} else {
  console.log('\nQA gate passed.');
}
