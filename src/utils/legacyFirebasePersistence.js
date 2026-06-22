import {
  loadStateFromFirebase,
  saveStateToFirebase,
  subscribeToState,
} from '../hooks/useFirebase.js';

export function createLegacyFirebasePersistenceAdapter({
  loadState = loadStateFromFirebase,
  saveState = saveStateToFirebase,
  subscribe = subscribeToState,
} = {}) {
  return {
    mode: 'legacy-firebase',
    loadState,
    async saveState(appState) {
      await saveState(appState);
      return { success: true };
    },
    subscribe(onStateChange) {
      return subscribe(onStateChange);
    },
  };
}
