import { useEffect, useRef, useState } from 'react';
import PlannerTabs from './PlannerTabs';
import DonatePanel from './DonatePanel';
import { formatCoupleNames } from '../utils/workspaceSettings';
import './AppShell.css';

export default function AppShell({
  activeTab,
  tabs,
  onTabChange,
  coupleNames,
  storageStatus = 'saved',
  lastSaved,
  lastBackupExportedAt,
  saveFailure,
  onRetrySave,
  onDismissSaveFailure,
  children,
}) {
  const [retrying, setRetrying] = useState(false);
  const [donateOpen, setDonateOpen] = useState(() => hasDonateReturnParams());
  const donateButtonRef = useRef(null);
  const donatePopoverRef = useRef(null);
  const storageTone = saveFailure
    ? 'error'
    : storageStatus === 'saving'
      ? 'saving'
      : 'saved';
  const storageLabel = {
    saved: '本機已啟用',
    saving: '本機儲存中',
    error: '本機儲存異常',
  }[storageTone];

  const handleRetrySave = async () => {
    if (retrying || !onRetrySave) return;
    setRetrying(true);
    try {
      await onRetrySave();
    } finally {
      setRetrying(false);
    }
  };


  useEffect(() => {
    if (!donateOpen) return undefined;

    const firstFocusable = donatePopoverRef.current?.querySelector(
      '[data-autofocus], button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setDonateOpen(false);
      donateButtonRef.current?.focus({ preventScroll: true });
    };

    const handlePointerDown = (event) => {
      const target = event.target;
      if (
        donatePopoverRef.current?.contains(target) ||
        donateButtonRef.current?.contains(target)
      ) {
        return;
      }
      setDonateOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [donateOpen]);

  return (
    <div id="root-layout" className="app-shell">
      <header className="app-shell__header">
        <div className="app-shell__brand-block">
          <span className="app-shell__brand-mark" aria-hidden="true" />
          <div className="app-shell__brand-text">
            <h1 className="app-shell__title">
              <span className="app-shell__eyebrow">{formatCoupleNames(coupleNames)} Wedding Seating</span>
              排座位幫手
            </h1>
          </div>
        </div>

        <div className="app-shell__status-group" aria-label="系統狀態">
          <div className="app-shell__donate-menu">
            <button
              ref={donateButtonRef}
              className={`app-shell__donate-button${donateOpen ? ' app-shell__donate-button--open' : ''}`}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={donateOpen}
              aria-controls={donateOpen ? 'app-shell-donate-popover' : undefined}
              onClick={() => setDonateOpen(open => !open)}
            >
              贊助
            </button>
            {donateOpen ? (
              <div
                ref={donatePopoverRef}
                id="app-shell-donate-popover"
                className="app-shell__donate-popover"
                role="dialog"
                aria-modal="false"
                aria-label="支持開發者"
              >
                <DonatePanel onRequestClose={() => {
                  setDonateOpen(false);
                  donateButtonRef.current?.focus({ preventScroll: true });
                }}
                />
              </div>
            ) : null}
          </div>
          <span className={`app-shell__status-pill app-shell__status-pill--${storageTone}`}>
            <span className="app-shell__status-dot" aria-hidden="true" />
            {storageLabel}
          </span>
          {lastSaved ? (
            <span className="app-shell__saved">最後儲存 {formatSaved(lastSaved)}</span>
          ) : (
            <span className="app-shell__saved">尚未儲存</span>
          )}
          <span className="app-shell__saved">
            {lastBackupExportedAt ? `上次備份 ${formatSaved(lastBackupExportedAt)}` : '尚未匯出備份'}
          </span>
        </div>
      </header>

      {saveFailure ? (
        <section className="app-shell__save-alert" role="alert" aria-label="本機儲存失敗">
          <div className="app-shell__save-alert-copy">
            <strong>{saveFailure.title ?? '最近變更尚未儲存在本機'}</strong>
            <span>{saveFailure.message ?? '請確認瀏覽器允許本機資料庫後重試。'}</span>
          </div>
          <div className="app-shell__save-alert-actions">
            <button className="btn btn-secondary" type="button" onClick={handleRetrySave} disabled={retrying || !onRetrySave}>
              {retrying ? '儲存中' : '重試儲存'}
            </button>
            <button className="btn btn-ghost" type="button" onClick={onDismissSaveFailure} aria-label="暫時關閉儲存失敗提示">
              暫時關閉
            </button>
          </div>
        </section>
      ) : null}

      <PlannerTabs tabs={tabs} activeTab={activeTab} onChange={onTabChange} />

      <div className="app-shell__main">
        {children}
      </div>
    </div>
  );
}

function hasDonateReturnParams() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.has('donate') || params.has('MerchantTradeNo') || params.has('merchantTradeNo');
}

function formatSaved(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '時間未知';
  return d.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
