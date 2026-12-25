import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './SeatMenu.css';

/** Keyboard menu for one seated guest. Escape or clicking elsewhere closes it. */
export default function SeatMenu({ guest, locked, anchor, onMove, onRemove, onEdit, onToggleLock, onDelete, onClose }) {
  const menuRef = useRef(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [position, setPosition] = useState({ left: anchor.left, top: anchor.bottom + 4 });

  // Beside the seat, kept inside the window.
  useLayoutEffect(() => {
    const box = menuRef.current?.getBoundingClientRect();
    if (!box) return;
    const below = anchor.bottom + 4;
    setPosition({
      left: Math.max(8, Math.min(anchor.left, window.innerWidth - box.width - 8)),
      top: below + box.height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - box.height - 4),
    });
  }, [anchor]);

  useEffect(() => {
    menuRef.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
    const closeOutside = event => {
      if (!menuRef.current?.contains(event.target)) onClose({ restoreFocus: false });
    };
    document.addEventListener('pointerdown', closeOutside, true);
    return () => document.removeEventListener('pointerdown', closeOutside, true);
    // Focus and listeners belong to the menu's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleKeyDown = event => {
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"]')];
    const index = items.indexOf(document.activeElement);
    const next = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];

    if (next !== undefined) {
      event.preventDefault();
      items[next].focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      onClose({ restoreFocus: true });
    }
  };

  const item = (label, action, className = '') => (
    <button type="button" role="menuitem" tabIndex={-1} className={className} onClick={action}>
      {label}
    </button>
  );

  return (
    <div
      ref={menuRef}
      className="seat-menu"
      role="menu"
      aria-label={`${guest.name} 的座位選單`}
      style={position}
      onKeyDown={handleKeyDown}
    >
      <p className="seat-menu__name" aria-hidden="true">{guest.name}</p>
      {item('移動到其他座位…', onMove)}
      {item('移回未分配', onRemove)}
      {item('編輯賓客資料', onEdit)}
      {item(locked ? '解除鎖定' : '鎖定座位', onToggleLock)}
      {item(
        confirmingDelete ? '再按一次確認刪除' : '刪除賓客',
        () => (confirmingDelete ? onDelete() : setConfirmingDelete(true)),
        'seat-menu__danger'
      )}
    </div>
  );
}
