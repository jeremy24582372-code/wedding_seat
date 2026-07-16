const MODAL_SELECTOR = '[role="dialog"][aria-modal="true"]';

export function hasOpenModalAbovePanel(panel, eventTarget) {
  const eventModal = eventTarget?.closest?.(MODAL_SELECTOR);
  if (eventModal && eventModal !== panel) return true;
  return Array.from(document.querySelectorAll(MODAL_SELECTOR))
    .some(dialog => dialog !== panel);
}
