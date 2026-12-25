/** Canvas undo/redo keyboard shortcuts. */
const TEXT_ENTRY_SELECTOR = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const MODAL_DIALOG_SELECTOR = '[role="dialog"][aria-modal="true"]';

/** 'undo', 'redo' or null. */
export function getHistoryShortcut(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  // Holding Shift or Caps Lock reports capital letters.
  const key = event.key?.toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  // Ctrl only: Cmd+Y opens the browser's history on macOS.
  if (key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey) return 'redo';
  return null;
}

/**
 * True when the keystroke belongs to someone else: a text field keeps its own
 * undo, and nothing behind an open modal dialog may change.
 */
export function isHistoryShortcutBlocked(event, root = globalThis.document) {
  if (event.defaultPrevented) return true;
  if (event.target?.isContentEditable || event.target?.closest?.(TEXT_ENTRY_SELECTOR)) return true;
  return Array.from(root?.querySelectorAll?.(MODAL_DIALOG_SELECTOR) ?? [])
    .some(dialog => !dialog.closest('[hidden], [inert], [aria-hidden="true"]'));
}
