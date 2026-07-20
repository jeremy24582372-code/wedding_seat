import { useRef } from 'react';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import './MobileOptionsDialog.css';

export default function MobileOptionsDialog({ id, title, description, groups, onClose }) {
  const backdropRef = useRef(null);
  const dialogRef = useRef(null);
  const firstOptionRef = useRef(null);
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  useDialogFocusScope({ containerRef: dialogRef, initialFocusRef: firstOptionRef, onClose });

  const handleBackdropClick = (event) => {
    if (event.target === backdropRef.current) onClose();
  };

  const handleOptionClick = (option) => {
    onClose();
    option.onSelect?.();
  };

  return (
    <div
      ref={backdropRef}
      className="mobile-options-dialog"
      role="presentation"
      data-mobile-modal="true"
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        className="mobile-options-dialog__panel"
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
      >
        <header className="mobile-options-dialog__header">
          <div>
            <h2 id={titleId}>{title}</h2>
            <p id={descriptionId}>{description}</p>
          </div>
          <button type="button" className="mobile-options-dialog__close" onClick={onClose}>
            關閉
          </button>
        </header>

        <div className="mobile-options-dialog__body">
          {groups.map((group, groupIndex) => (
            <section
              key={group.id}
              className="mobile-options-dialog__group"
              aria-labelledby={`${id}-group-${group.id}`}
            >
              <h3 id={`${id}-group-${group.id}`}>{group.label}</h3>
              <div className="mobile-options-dialog__options">
                {group.options.map((option, optionIndex) => (
                  <button
                    key={option.id}
                    ref={groupIndex === 0 && optionIndex === 0 ? firstOptionRef : undefined}
                    type="button"
                    className="mobile-options-dialog__option"
                    id={option.id}
                    data-tour={option.dataTour}
                    disabled={!option.onSelect}
                    onClick={() => handleOptionClick(option)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div data-onboarding-coach-host />
      </div>
    </div>
  );
}
