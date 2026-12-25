import { useCallback, useEffect, useState } from 'react';

/**
 * A module fetched on first use. A failed fetch is forgotten so it can be tried again,
 * but Safari remembers a failed import until the page is reloaded: after a second
 * failure (`stillFailing`), offer a reload.
 */
export function lazyModule(load) {
  let loaded = null;
  let pending = null;
  let failures = 0;
  const fetchModule = () => {
    if (loaded) return Promise.resolve(loaded);
    pending ??= load().then(
      module => {
        loaded = module;
        return module;
      },
      error => {
        pending = null;
        throw error;
      }
    );
    return pending;
  };

  return {
    get: () => loaded,
    stillFailing: () => !loaded && failures > 1,
    // Only a load someone is waiting for counts; a silent preload does not.
    load: () => fetchModule().catch(error => {
      failures += 1;
      throw error;
    }),
    preload: () => { fetchModule().catch(() => {}); },
  };
}

export const xlsxModule = lazyModule(() => import('xlsx'));
export const floorExportModule = lazyModule(() => import('../components/FloorDesignExportModal.jsx'));
export const onboardingModule = lazyModule(() => import('../components/OnboardingOverlay.jsx'));

/** Fetches `lazy` while `wanted`, and reports a failure that `retry` can clear. */
export function useLazyModule(lazy, wanted) {
  const [result, setResult] = useState({ module: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const module = result.module ?? lazy.get();

  useEffect(() => {
    if (!wanted || result.module) return undefined;
    let active = true;
    lazy.load().then(
      loaded => { if (active) setResult({ module: loaded, failed: false }); },
      error => {
        console.error('[lazyModule] load failed:', error);
        if (active) setResult({ module: null, failed: true });
      }
    );
    return () => { active = false; };
  }, [attempt, lazy, result.module, wanted]);

  const retry = useCallback(() => {
    setResult({ module: null, failed: false });
    setAttempt(value => value + 1);
  }, []);

  return { module, failed: !module && result.failed, stillFailing: lazy.stillFailing(), retry };
}
