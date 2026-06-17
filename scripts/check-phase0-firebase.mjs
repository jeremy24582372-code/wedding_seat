import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const projectRoot = process.cwd();
const useFirebaseSource = readFileSync(resolve(projectRoot, 'src/hooks/useFirebase.js'), 'utf8');
const persistedStoreSource = readFileSync(resolve(projectRoot, 'src/hooks/usePersistedSeatingStore.js'), 'utf8');
const seatingStateSource = readFileSync(resolve(projectRoot, 'src/hooks/useSeatingState.js'), 'utf8');
const firebaseSource = readFileSync(resolve(projectRoot, 'src/firebase.js'), 'utf8');
const appSource = readFileSync(resolve(projectRoot, 'src/App.jsx'), 'utf8');

const failures = [];

function expect(condition, message) {
  if (!condition) failures.push(message);
}

function containsAll(source, fragments) {
  return fragments.every(fragment => source.includes(fragment));
}

expect(
  containsAll(firebaseSource, [
    'let db = null',
    'if (firebaseConfig.databaseURL)',
    'console.warn(',
    'export { db }',
  ]),
  'Firebase init must stay guarded so missing env vars enter local-only mode instead of crashing.'
);

expect(
  containsAll(useFirebaseSource, [
    'if (!db) return',
    'guests:',
    'tables:',
    'tablePositions:',
    'unassignedGuestIds:',
    'partyRows:',
    'guestGroups:',
    'seatingRules:',
    'lockedAssignments:',
    'lastSaved:',
  ]),
  'saveStateToFirebase must no-op when unconfigured and persist every AppState top-level field.'
);

expect(
  containsAll(useFirebaseSource, [
    "ref(db, '.info/connected')",
    "'connected'",
    "'disconnected'",
    "'unconfigured'",
  ]),
  'useFirebaseStatus must expose connected, disconnected, and unconfigured states.'
);

expect(
  containsAll(persistedStoreSource, [
    'const saveNow = useCallback(async () =>',
    'await saveStateToFirebase(stateRef.current);',
    'throw error;',
  ]),
  'saveNow must await the Firebase write and rethrow failures so manual-save callers can surface them.'
);

expect(
  containsAll(persistedStoreSource, [
    'const [saveFailure, setSaveFailure] = useState(null);',
    'recordFirebaseSaveFailure',
    'commitFirebaseSave',
    "commitFirebaseSave(pendingState.current, 'flush')",
    "commitFirebaseSave(next, 'autosave')",
    'retryFailedSave',
    'dismissSaveFailure',
  ]),
  'Autosave and flush failures must be captured in observable saveFailure state with retry and dismiss actions.'
);

expect(
  !/saveStateToFirebase\([\s\S]*?\)\.catch\(err =>[\s\S]*?console\.error\([\s\S]*?\)\s*\);/.test(persistedStoreSource),
  'Autosave/flush failures must not use the old console-only catch pattern.'
);

expect(
  containsAll(seatingStateSource, [
    'saveFailure,',
    'retryFailedSave,',
    'dismissSaveFailure,',
  ]),
  'useSeatingState must expose the persisted-store save failure and retry contract to App.'
);

expect(
  containsAll(appSource, [
    'saveFailure: firebaseSaveFailure',
    'retryFailedSave',
    'dismissSaveFailure',
    'visibleSaveFailure',
    'handleRetrySaveFailure',
    'saveFailure={visibleSaveFailure}',
  ]),
  'App must wire Firebase autosave failure into the AppShell save failure surface with retry.'
);

const usesLastSavedOnlyConflictGuard = containsAll(persistedStoreSource, [
  'const localLastSaved = stateRef.current.lastSaved',
  'const remoteLastSaved = fbData.lastSaved ?? null',
  'new Date(remoteLastSaved) < new Date(localLastSaved)',
]);
const hasConflictMetadata =
  /clientId|revision|writeId|updatedBy|runTransaction|transaction\(/.test(
    `${useFirebaseSource}\n${persistedStoreSource}`
  );

expect(
  usesLastSavedOnlyConflictGuard,
  'P0-G expected to find the current lastSaved-based remote overwrite guard.'
);

if (usesLastSavedOnlyConflictGuard && !hasConflictMetadata) {
  console.log(
    'P0-G needs-live-integration: concurrent RTDB conflict remains lastSaved-only; local source review cannot prove live dual-client recovery.'
  );
}

if (failures.length > 0) {
  console.error('Phase 0 Firebase smoke failed:');
  failures.forEach(failure => console.error(`- ${failure}`));
  process.exitCode = 1;
} else {
  console.log('Phase 0 Firebase smoke passed.');
}
