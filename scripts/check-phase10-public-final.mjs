import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_MODULE_FILES } from './lib/read-module-sources.mjs';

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
  ...APP_MODULE_FILES,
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

const aggregateQaSource = read('scripts/check-qa.mjs');
assert(
  aggregateQaSource.includes('scripts/check-phase8-cloudflare-pages.mjs') &&
    aggregateQaSource.includes('scripts/check-phase9-donate-spike.mjs') &&
    aggregateQaSource.includes('scripts/check-phase10-public-final.mjs'),
  'Aggregate QA must execute the current Cloudflare, Donate, and public-final release gates.',
);

console.log('Phase 10 public final QA check passed.');
