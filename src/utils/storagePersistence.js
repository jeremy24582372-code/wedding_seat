export const PERSIST_REQUESTED_KEY = 'wedding-seating-persist-requested:v1';

/**
 * Asks the browser, once per browser, not to evict this site's data under storage
 * pressure. The browser may refuse, so nothing in the UI depends on the answer.
 * Never throws.
 */
export async function requestPersistentStorage({
  manager = globalThis.navigator?.storage,
  storage,
} = {}) {
  try {
    if (typeof manager?.persist !== 'function') return null;
    try {
      const flags = storage ?? globalThis.localStorage;
      if (flags.getItem(PERSIST_REQUESTED_KEY)) return null;
      flags.setItem(PERSIST_REQUESTED_KEY, new Date().toISOString());
    } catch {
      // Without localStorage the browser is simply asked again after a reload.
    }
    return await manager.persist();
  } catch {
    return null;
  }
}
