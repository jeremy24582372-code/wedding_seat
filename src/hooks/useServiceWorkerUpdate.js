import { useCallback, useEffect, useRef, useState } from 'react';

const SKIP_WAITING_TIMEOUT_MS = 3000;

export function useServiceWorkerUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateSource, setUpdateSource] = useState('waiting');
  const [updating, setUpdating] = useState(false);
  const registrationRef = useRef(null);
  const waitingWorkerRef = useRef(null);
  const initialControllerRef = useRef(null);
  const controllerChangedByOtherTabRef = useRef(false);
  const userInitiatedReloadRef = useRef(false);
  const reloadingRef = useRef(false);
  const timeoutRef = useRef(null);

  const triggerReload = useCallback(() => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    clearTimeout(timeoutRef.current);
    window.location.reload();
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return undefined;

    let cancelled = false;
    let activeController = navigator.serviceWorker.controller;
    initialControllerRef.current = activeController;

    const markWaiting = (worker) => {
      if (cancelled || !worker) return;
      waitingWorkerRef.current = worker;
      setUpdateSource('waiting');
      setUpdateAvailable(true);
    };

    const handleControllerChange = () => {
      if (cancelled) return;
      const nextController = navigator.serviceWorker.controller;
      if (!activeController) {
        // First-time install clients.claim(): record the initial active controller
        // without flagging a version update.
        activeController = nextController;
        initialControllerRef.current = nextController;
        return;
      }
      if (nextController === activeController) return;
      activeController = nextController;
      if (userInitiatedReloadRef.current) {
        triggerReload();
        return;
      }
      controllerChangedByOtherTabRef.current = true;
      waitingWorkerRef.current = null;
      setUpdateSource('external');
      setUpdateAvailable(true);
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    const handleUpdateFound = (registration, hadControllerAtRegister) => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed'
          && hadControllerAtRegister
          && registration.waiting
        ) {
          markWaiting(registration.waiting);
        }
      });
    };

    const onUpdateFoundListener = () => {
      if (registrationRef.current) {
        handleUpdateFound(registrationRef.current, Boolean(navigator.serviceWorker.controller));
      }
    };

    const registerSw = async () => {
      try {
        const hadController = Boolean(navigator.serviceWorker.controller);
        const base = import.meta.env.BASE_URL || '/';
        const normalizedBase = base.endsWith('/') ? base : `${base}/`;
        const registration = await navigator.serviceWorker.register(`${normalizedBase}sw.js`, {
          scope: normalizedBase,
          updateViaCache: 'none',
        });
        if (cancelled) return;
        registrationRef.current = registration;

        if (hadController && registration.waiting) {
          markWaiting(registration.waiting);
        } else if (hadController && registration.installing) {
          handleUpdateFound(registration, true);
        }
        registration.addEventListener('updatefound', onUpdateFoundListener);
      } catch (err) {
        console.warn('[sw] Service worker registration skipped:', err);
      }
    };

    if (document.readyState === 'complete') {
      registerSw();
    } else {
      window.addEventListener('load', registerSw, { once: true });
    }

    return () => {
      cancelled = true;
      clearTimeout(timeoutRef.current);
      window.removeEventListener('load', registerSw);
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      registrationRef.current?.removeEventListener('updatefound', onUpdateFoundListener);
    };
  }, [triggerReload]);

  const applyUpdate = useCallback(async (beforeReload, onError) => {
    if (reloadingRef.current || updating) return { ok: false, reason: 'busy' };
    setUpdating(true);

    try {
      if (typeof beforeReload === 'function') {
        const preflight = await beforeReload();
        if (preflight && preflight.ok === false) {
          setUpdating(false);
          onError?.(preflight.message ?? '無法先儲存目前排座資料，已取消更新。');
          return { ok: false, reason: preflight.reason ?? 'preflight-blocked' };
        }
      }
    } catch (err) {
      setUpdating(false);
      onError?.(`更新前儲存失敗，已取消更新：${err?.message ?? '請先處理儲存錯誤或匯出備份後再試。'}`);
      return { ok: false, reason: 'save-failed', error: err };
    }

    const activeWaiting = registrationRef.current?.waiting ?? waitingWorkerRef.current;
    const alreadyActivated = controllerChangedByOtherTabRef.current
      || !activeWaiting
      || activeWaiting.state === 'activated'
      || activeWaiting.state === 'redundant';

    if (alreadyActivated) {
      triggerReload();
      return { ok: true, mode: 'direct-reload' };
    }

    userInitiatedReloadRef.current = true;
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      if (reloadingRef.current) return;
      const currentController = navigator.serviceWorker?.controller ?? null;
      if (currentController && currentController !== initialControllerRef.current) {
        triggerReload();
        return;
      }
      userInitiatedReloadRef.current = false;
      setUpdating(false);
      onError?.('更新等待逾時，請重新整理頁面以套用最新版本。');
    }, SKIP_WAITING_TIMEOUT_MS);

    activeWaiting.postMessage({ type: 'SKIP_WAITING' });
    return { ok: true, mode: 'skip-waiting' };
  }, [triggerReload, updating]);

  const dismissUpdate = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  return {
    updateAvailable,
    updateSource,
    updating,
    applyUpdate,
    dismissUpdate,
  };
}
