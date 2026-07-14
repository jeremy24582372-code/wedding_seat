import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import './MobileWorkspace.css';

const MOBILE_NAV_ITEMS = [
  { id: 'canvas', label: '畫布' },
  { id: 'guests', label: '賓客' },
  { id: 'objects', label: '物件' },
  { id: 'more', label: '更多' },
];

export default function MobileWorkspace({
  activePanel = 'canvas',
  onPanelChange = () => {},
  unassignedCount = 0,
  selectionLabel = '未選取',
}) {
  const triggerRef = useRef(null);
  const previousPanelRef = useRef('canvas');

  const closePanel = useCallback(() => {
    onPanelChange('canvas');
  }, [onPanelChange]);

  useLayoutEffect(() => {
    const previousPanel = previousPanelRef.current;
    previousPanelRef.current = activePanel;

    if (activePanel === 'canvas') {
      if (previousPanel !== 'canvas') {
        triggerRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    const panel = document.getElementById(`mobile-${activePanel}-sheet`);
    panel?.querySelector('[data-mobile-sheet-close]')?.focus({ preventScroll: true });
  }, [activePanel]);

  useEffect(() => {
    if (activePanel === 'canvas') return undefined;

    const panel = document.getElementById(`mobile-${activePanel}-sheet`);
    const getFocusableElements = () => Array.from(panel?.querySelectorAll(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    ) ?? []).filter(element => !element.hasAttribute('inert'));

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePanel();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusableElements = getFocusableElements();
      if (focusableElements.length === 0) return;

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];
      if (!panel?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activePanel, closePanel]);

  return (
    <>
      {activePanel !== 'canvas' ? (
        <div
          className="mobile-workspace__backdrop"
          onClick={closePanel}
          aria-hidden="true"
        />
      ) : null}

      <nav
        className="mobile-workspace__nav"
        aria-label="手機座位圖導覽"
      >
        {MOBILE_NAV_ITEMS.map(item => {
          const isActive = activePanel === item.id;
          const meta = item.id === 'guests'
            ? `${unassignedCount} 位`
            : item.id === 'objects'
              ? selectionLabel
              : null;

          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-workspace__nav-item${isActive ? ' mobile-workspace__nav-item--active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              aria-controls={item.id === 'canvas' ? undefined : `mobile-${item.id}-sheet`}
              onClick={(event) => {
                if (item.id !== 'canvas') triggerRef.current = event.currentTarget;
                onPanelChange(isActive && item.id !== 'canvas' ? 'canvas' : item.id);
              }}
            >
              <span className={`mobile-workspace__nav-mark mobile-workspace__nav-mark--${item.id}`} aria-hidden="true" />
              <span>{item.label}</span>
              {meta ? <small>{meta}</small> : null}
            </button>
          );
        })}
      </nav>
    </>
  );
}

export function MobileSheetHeader({ id, title, onClose }) {
  return (
    <header className="seating-workspace__mobile-sheet-header">
      <h2 id={id}>{title}</h2>
      <button type="button" onClick={onClose} aria-label={`關閉${title}面板`} data-mobile-sheet-close>
        關閉
      </button>
    </header>
  );
}
