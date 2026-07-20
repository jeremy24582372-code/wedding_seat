import { useEffect, useLayoutEffect, useRef } from 'react';

const MODAL_DIALOG_SELECTOR = '[role="dialog"][aria-modal="true"]';
const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  '[href]',
  'input:not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container) {
  return Array.from(container?.querySelectorAll(FOCUSABLE_SELECTOR) ?? [])
    .filter(element => (
      element instanceof HTMLElement
      && !element.hidden
      && !element.hasAttribute('inert')
      && element.getAttribute('aria-hidden') !== 'true'
    ));
}

export function isTopmostDialogScope(container) {
  const dialogs = Array.from(document.querySelectorAll(MODAL_DIALOG_SELECTOR))
    .filter(dialog => (
      dialog instanceof HTMLElement
      && !dialog.hidden
      && !dialog.hasAttribute('inert')
      && dialog.getAttribute('aria-hidden') !== 'true'
    ));
  return dialogs.at(-1) === container;
}

export function useDialogFocusScope({ containerRef, initialFocusRef, returnFocusRef, onClose }) {
  const onCloseRef = useRef(onClose);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const container = containerRef.current;
    if (!(container instanceof HTMLElement)) return undefined;

    const previousActiveElement = document.activeElement;
    const preferredReturnTarget = returnFocusRef?.current;
    const focusFrame = window.requestAnimationFrame(() => {
      const preferredTarget = initialFocusRef?.current;
      const target = preferredTarget instanceof HTMLElement
        ? preferredTarget
        : getFocusableElements(container)[0] ?? container;
      target.focus({ preventScroll: true });
    });

    const handleKeyDown = (event) => {
      if (event.defaultPrevented || !isTopmostDialogScope(container)) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusableElements = getFocusableElements(container);
      if (focusableElements.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];
      if (!container.contains(document.activeElement)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown);
      const returnTarget = (
        preferredReturnTarget instanceof HTMLElement
        && preferredReturnTarget.isConnected
      )
        ? preferredReturnTarget
        : previousActiveElement;
      if (returnTarget instanceof HTMLElement && returnTarget.isConnected) {
        returnTarget.focus({ preventScroll: true });
      }
    };
  }, [containerRef, initialFocusRef, returnFocusRef]);
}
