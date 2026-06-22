import { useEffect, useId, useRef } from 'react';
import './ConfirmDialog.css';

export default function ConfirmDialog({ config, onCancel, onConfirm, onSecondary }) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef(null);
  const cancelRef = useRef(null);

  const {
    kicker = '需要確認',
    title,
    description,
    tone = 'warning',
    items = [],
    metrics = [],
    details = [],
    cancelLabel = '取消',
    secondaryLabel = '',
    secondaryTone = 'secondary',
    confirmLabel = '確認',
    confirmTone = 'primary',
  } = config;

  useEffect(() => {
    const previousActiveElement = document.activeElement;
    cancelRef.current?.focus();
    return () => {
      if (previousActiveElement instanceof HTMLElement) {
        previousActiveElement.focus();
      }
    };
  }, []);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = panelRef.current?.querySelectorAll(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    );
    if (!focusable?.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className={`confirm-dialog confirm-dialog--${tone}`} role="presentation" onKeyDown={handleKeyDown}>
      <div
        ref={panelRef}
        className="confirm-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
      >
        <header className="confirm-dialog__header">
          <div className="confirm-dialog__mark" aria-hidden="true" />
          <div>
            <p className="confirm-dialog__kicker">{kicker}</p>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descId}>{description}</p> : null}
          </div>
        </header>

        {metrics.length > 0 ? (
          <dl className="confirm-dialog__metrics" aria-label="風險數據">
            {metrics.map(metric => (
              <div key={metric.label}>
                <dt>{metric.label}</dt>
                <dd>{metric.value}</dd>
                {metric.note ? <small>{metric.note}</small> : null}
              </div>
            ))}
          </dl>
        ) : null}

        {items.length > 0 ? (
          <ul className="confirm-dialog__list">
            {items.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}

        {details.length > 0 ? (
          <div className="confirm-dialog__details">
            {details.map(detail => (
              <p key={detail}>{detail}</p>
            ))}
          </div>
        ) : null}

        <footer className="confirm-dialog__footer">
          <button ref={cancelRef} className="btn btn-secondary" type="button" onClick={onCancel}>
            {cancelLabel}
          </button>
          {secondaryLabel ? (
            <button
              className={`btn ${secondaryTone === 'warning' ? 'confirm-dialog__confirm-warning' : 'btn-secondary'}`}
              type="button"
              onClick={onSecondary}
            >
              {secondaryLabel}
            </button>
          ) : null}
          <button
            className={`btn ${confirmTone === 'danger' ? 'btn-danger' : confirmTone === 'warning' ? 'confirm-dialog__confirm-warning' : 'btn-primary'}`}
            type="button"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}