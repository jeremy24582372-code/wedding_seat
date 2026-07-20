import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import DonatePanel from './DonatePanel';

export default function DonateDialog({ onClose, returnFocusRef }) {
  const dialogRef = useRef(null);

  useDialogFocusScope({
    containerRef: dialogRef,
    returnFocusRef,
    onClose,
  });

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="donate-dialog" role="presentation" data-mobile-modal="true">
      <div
        ref={dialogRef}
        className="donate-dialog__panel"
        id="app-shell-donate-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="donate-panel-title"
        aria-describedby="donate-panel-intro donate-panel-description"
        tabIndex={-1}
      >
        <DonatePanel variant="mobile" onRequestClose={onClose} />
      </div>
    </div>,
    document.body,
  );
}
