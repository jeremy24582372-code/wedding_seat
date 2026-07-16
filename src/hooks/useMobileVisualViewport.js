import { useEffect } from 'react';
import { getMobileViewportMetrics } from '../utils/mobileViewport';

const MOBILE_VIEWPORT_PROPERTIES = [
  '--mobile-visual-viewport-height',
  '--mobile-visual-viewport-width',
  '--mobile-visual-viewport-offset-top',
  '--mobile-visual-viewport-offset-left',
  '--mobile-keyboard-inset',
];

const MOBILE_FORM_FIELD_SELECTOR = 'input, select, textarea, [contenteditable="true"]';
const MOBILE_VIEWPORT_SURFACE_SELECTOR = '[data-mobile-sheet="true"], [data-mobile-modal="true"]';

export function useMobileVisualViewport(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;

    const root = document.documentElement;
    const visualViewport = window.visualViewport;
    let syncFrame = 0;
    let focusFrame = 0;

    const scrollFocusedFieldIntoView = () => {
      const activeElement = document.activeElement;
      if (
        !(activeElement instanceof HTMLElement)
        || !activeElement.matches(MOBILE_FORM_FIELD_SELECTOR)
        || !activeElement.closest(MOBILE_VIEWPORT_SURFACE_SELECTOR)
      ) {
        return;
      }
      activeElement.scrollIntoView({ block: 'nearest' });
    };

    const syncViewport = () => {
      syncFrame = 0;
      const metrics = getMobileViewportMetrics({
        layoutHeight: window.innerHeight,
        viewportHeight: visualViewport?.height ?? window.innerHeight,
        viewportOffsetTop: visualViewport?.offsetTop ?? 0,
        viewportOffsetLeft: visualViewport?.offsetLeft ?? 0,
        viewportScale: visualViewport?.scale ?? 1,
      });

      root.style.setProperty('--mobile-visual-viewport-height', `${metrics.height}px`);
      root.style.setProperty('--mobile-visual-viewport-width', `${visualViewport?.width ?? window.innerWidth}px`);
      root.style.setProperty('--mobile-visual-viewport-offset-top', `${metrics.offsetTop}px`);
      root.style.setProperty('--mobile-visual-viewport-offset-left', `${metrics.offsetLeft}px`);
      root.style.setProperty('--mobile-keyboard-inset', `${metrics.keyboardInset}px`);

      if (metrics.keyboardOpen) {
        root.dataset.mobileKeyboardOpen = 'true';
        scrollFocusedFieldIntoView();
      } else {
        delete root.dataset.mobileKeyboardOpen;
      }
    };

    const scheduleSync = () => {
      if (syncFrame) return;
      syncFrame = window.requestAnimationFrame(syncViewport);
    };

    const handleFocusIn = (event) => {
      const target = event.target;
      if (
        !(target instanceof HTMLElement)
        || !target.matches(MOBILE_FORM_FIELD_SELECTOR)
        || !target.closest(MOBILE_VIEWPORT_SURFACE_SELECTOR)
      ) {
        return;
      }

      if (focusFrame) window.cancelAnimationFrame(focusFrame);
      focusFrame = window.requestAnimationFrame(() => {
        focusFrame = 0;
        target.scrollIntoView({ block: 'nearest' });
      });
    };

    scheduleSync();
    visualViewport?.addEventListener('resize', scheduleSync);
    visualViewport?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', scheduleSync);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      visualViewport?.removeEventListener('resize', scheduleSync);
      visualViewport?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', scheduleSync);
      document.removeEventListener('focusin', handleFocusIn);
      if (syncFrame) window.cancelAnimationFrame(syncFrame);
      if (focusFrame) window.cancelAnimationFrame(focusFrame);
      MOBILE_VIEWPORT_PROPERTIES.forEach(property => root.style.removeProperty(property));
      delete root.dataset.mobileKeyboardOpen;
    };
  }, [enabled]);
}
