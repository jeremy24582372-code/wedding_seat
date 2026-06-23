import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function fail(message) {
  console.error(`Phase 10 public final QA check failed: ${message}`);
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

const publicRuntimeSources = [
  'src/main.jsx',
  'src/App.jsx',
  'src/components/AppShell.jsx',
  'src/components/DashboardHome.jsx',
  'src/components/Toolbar.jsx',
  'src/components/EventManager.jsx',
  'src/hooks/usePersistedSeatingStore.js',
  'src/hooks/useGuestImportFlow.js',
  'src/hooks/useExport.js',
  'src/utils/indexedDbPersistence.js',
  'src/utils/portableSnapshot.js',
].map(read).join('\n');

assert(
  !/Firebase|VITE_FIREBASE_|databaseURL|syncToGoogleSheets|同步試算表|同步到試算表|VITE_PASSWORD_HASH/.test(publicRuntimeSources),
  'Public runtime sources must not expose Firebase status/config, password gate, or Google Sheets write-back flows.',
);

const publicImportSources = [
  'src/components/ImportGuestsModal.jsx',
  'src/hooks/useGoogleSheets.js',
].map(read).join('\n');

assert(
  !/VITE_SHEETS_URL|import\.meta\.env/.test(publicImportSources),
  'Public Google Sheets import must not prefill or fallback to a shared build-time Apps Script URL.',
);

const workflow = read('.github/workflows/deploy.yml');
assert(
  !/VITE_FIREBASE_|VITE_PASSWORD_HASH|VITE_SHEETS_URL/.test(workflow),
  'Compatibility deployment workflow must not inject legacy Firebase, password, or shared Sheets secrets into public builds.',
);

for (const artifact of [
  'Plan/wedding-seat-local-first-phase8-cloudflare-pages.md',
  'Plan/wedding-seat-local-first-phase9-donate-spike.md',
  'Plan/wedding-seat-local-first-phase10-public-final-qa.md',
  '.agents/qa_scratch/public_final_qa.md',
]) {
  assert(existsSync(resolve(projectRoot, artifact)), `Missing final public QA artifact: ${artifact}.`);
}

const phase10Artifact = read('Plan/wedding-seat-local-first-phase10-public-final-qa.md');
assert(
  /P0：無/.test(phase10Artifact) && /P1：無/.test(phase10Artifact),
  'Phase 10 artifact must state P0/P1 release status explicitly.',
);
assert(
  /Cloudflare Pages/.test(phase10Artifact) &&
    /IndexedDB/.test(phase10Artifact) &&
    /Google Sheets import-only/.test(phase10Artifact) &&
    /Donate/.test(phase10Artifact),
  'Phase 10 artifact must cover Cloudflare, IndexedDB, Google Sheets import-only, and Donate scope.',
);

console.log('Phase 10 public final QA check passed.');
