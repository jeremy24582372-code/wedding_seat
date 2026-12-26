import { useEffect, useId, useRef, useState } from 'react';
import PlannerTabs from './PlannerTabs';
import DonateDialog from './DonateDialog';
import DonatePanel from './DonatePanel';
import { formatCoupleNames } from '../utils/workspaceSettings';
import { useMobileVisualViewport } from '../hooks/useMobileVisualViewport';
import { useMobileWorkspaceMode } from '../hooks/useMobileWorkspaceMode';
import './AppShell.css';

const LEGAL_NOTICES = {
  terms: {
    title: '使用條款',
    paragraphs: [
      '本網站為免費提供之婚禮座位安排工具，使用者可自行輸入、匯入、編輯與匯出座位資料。',
      '使用者自行輸入或匯入之賓客資料、桌次資料與座位安排內容，仍由使用者自行管理與負責，本網站作者不主張該等資料之權利。',
      '本網站僅作為座位安排輔助工具，不保證所有資料、排版、匯出結果或瀏覽器儲存狀態在任何環境下皆完全正確或永久保存。使用者應自行備份重要資料。',
      '未經網站作者書面同意，不得將本網站之程式碼、介面、文字、圖示、功能流程或其他內容重製、改作、散布、轉售、上架為其他服務，或作為商業用途。',
    ],
  },
  privacy: {
    title: '隱私權說明',
    paragraphs: [
      '本網站重視使用者與賓客資料隱私。',
      '本網站設計上不要求註冊帳號，也不主動將使用者輸入的賓客名單、桌次資料、座位安排內容上傳至網站作者之伺服器。',
      '使用者輸入的資料主要儲存在使用者自己的瀏覽器或裝置中。若使用者清除瀏覽器資料、更換裝置或使用不同瀏覽器，資料可能無法保留，請自行匯出備份。',
      '若使用者使用 Google Sheet 匯入功能，相關資料之讀取與權限仍依 Google 服務與使用者授權設定為準。',
      '本網站可能因網站託管服務、瀏覽器、第三方工具或金流服務產生必要的技術性紀錄，例如 IP、瀏覽器資訊、交易紀錄或錯誤紀錄；此類資料依各服務提供者之政策處理。',
    ],
  },
};

export default function AppShell({
  activeTab,
  tabs,
  onTabChange,
  coupleNames,
  storageStatus = 'saved',
  lastSaved,
  lastBackupExportedAt,
  hasBackupContent = true,
  saveFailure,
  onRetrySave,
  onDismissSaveFailure,
  loadFailed = false,
  conflict,
  hasUnsavedChanges = false,
  onLoadLatestVersion,
  onSaveAsNewActivity,
  onClearAllLocalData,
  isOnboardingActive = false,
  onStartOnboarding,
  onSkipOnboarding,
  updateBanner = null,
  children,
}) {
  const [retrying, setRetrying] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [donateOpen, setDonateOpen] = useState(() => hasDonateReturnParams());
  const [legalDialog, setLegalDialog] = useState(null);
  const donateButtonRef = useRef(null);
  const donatePopoverRef = useRef(null);
  const isMobileDonate = useMobileWorkspaceMode();
  useMobileVisualViewport();
  // A dismissed failure has no banner, but the data is still not saved.
  const storageTone = saveFailure || conflict || storageStatus === 'error'
    ? 'error'
    : storageStatus === 'saving'
      ? 'saving'
      : 'saved';
  const showsUnsaved = storageTone === 'error' && hasUnsavedChanges;
  const storageLabel = loadFailed
    ? '本機讀取失敗'
    : showsUnsaved
      ? '變更未儲存'
      : {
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

  const handleResolveConflict = async (resolve) => {
    if (resolving || !resolve) return;
    setResolving(true);
    try {
      await resolve();
    } finally {
      setResolving(false);
    }
  };

  const handleDonateClose = () => {
    setDonateOpen(false);
    donateButtonRef.current?.focus({ preventScroll: true });
  };

  const handleOpenLegalDialog = (dialogName) => {
    setDonateOpen(false);
    setLegalDialog(dialogName);
  };

  const handleTourButtonClick = (event) => {
    if (isOnboardingActive) {
      onSkipOnboarding?.();
      return;
    }
    setDonateOpen(false);
    setLegalDialog(null);
    onStartOnboarding?.(event.currentTarget);
  };

  useEffect(() => {
    if (!donateOpen || isMobileDonate) return undefined;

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
  }, [donateOpen, isMobileDonate]);

  return (
    <div
      id="root-layout"
      className={`app-shell${isOnboardingActive ? ' app-shell--onboarding-active' : ''}`}
      data-active-tab={activeTab}
    >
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
          <div className="app-shell__utility-actions">
            <button
              className={`app-shell__tour-button${isOnboardingActive ? ' app-shell__tour-button--active' : ''}`}
              type="button"
              onClick={handleTourButtonClick}
            >
              {isOnboardingActive ? '結束引導' : '新手引導'}
            </button>
            <div className="app-shell__donate-menu">
              <button
                ref={donateButtonRef}
                className={`app-shell__donate-button${donateOpen ? ' app-shell__donate-button--open' : ''}`}
                type="button"
                aria-haspopup="dialog"
                aria-label="支持開發者"
                aria-expanded={donateOpen}
                aria-controls={donateOpen ? (isMobileDonate ? 'app-shell-donate-dialog' : 'app-shell-donate-popover') : undefined}
                onClick={() => setDonateOpen(open => !open)}
              >
                贊助
              </button>
              {donateOpen && !isMobileDonate ? (
                <div
                  ref={donatePopoverRef}
                  id="app-shell-donate-popover"
                  className="app-shell__donate-popover"
                  role="dialog"
                  aria-modal="false"
                  aria-labelledby="donate-panel-title"
                  aria-describedby="donate-panel-intro donate-panel-description"
                >
                  <DonatePanel variant="popover" onRequestClose={handleDonateClose} />
                </div>
              ) : null}
            </div>
          </div>
          <div className="app-shell__storage-summary">
            <span className={`app-shell__status-pill app-shell__status-pill--${storageTone}`}>
              <span className="app-shell__status-dot" aria-hidden="true" />
              {storageLabel}
            </span>
            {lastSaved && !showsUnsaved ? (
              <span className="app-shell__saved app-shell__saved--last">最後儲存 {formatSaved(lastSaved)}</span>
            ) : (
              <span className="app-shell__saved app-shell__saved--last">尚未儲存</span>
            )}
            <span className="app-shell__saved app-shell__saved--backup" data-tour="backup-warning">
              {lastBackupExportedAt
                ? `上次備份 ${formatSaved(lastBackupExportedAt)}`
                : hasBackupContent ? '尚未備份' : '尚無需備份'}
            </span>
          </div>
        </div>
      </header>

      {donateOpen && isMobileDonate ? (
        <DonateDialog onClose={handleDonateClose} returnFocusRef={donateButtonRef} />
      ) : null}

      {conflict ? (
        <section className="app-shell__save-alert" role="alert" aria-label="分頁版本衝突">
          <div className="app-shell__save-alert-copy">
            <strong>{describeConflict(conflict).title}</strong>
            <span>{describeConflict(conflict).message}</span>
          </div>
          <div className="app-shell__save-alert-actions">
            {conflict.reason === 'deleted' && !conflict.recovered ? null : (
              <button className="btn btn-secondary" type="button" onClick={() => handleResolveConflict(onLoadLatestVersion)} disabled={resolving}>
                {conflict.reason === 'deleted' ? '捨棄這份內容' : '載入最新版'}
              </button>
            )}
            <button className="btn btn-primary" type="button" onClick={() => handleResolveConflict(onSaveAsNewActivity)} disabled={resolving}>
              另存為新活動
            </button>
          </div>
        </section>
      ) : saveFailure ? (
        <section className="app-shell__save-alert" role="alert" aria-label={loadFailed ? '本機讀取失敗' : '本機儲存失敗'}>
          <div className="app-shell__save-alert-copy">
            <strong>{saveFailure.title ?? '最近變更尚未儲存在本機'}</strong>
            <span>{saveFailure.message ?? '請確認瀏覽器允許本機資料庫後重試。'}</span>
          </div>
          <div className="app-shell__save-alert-actions">
            <button className="btn btn-secondary" type="button" onClick={handleRetrySave} disabled={retrying || !onRetrySave}>
              {loadFailed
                ? (retrying ? '讀取中' : '重新讀取')
                : (retrying ? '儲存中' : '重試儲存')}
            </button>
            {loadFailed ? (
              <button className="btn btn-ghost" type="button" onClick={onClearAllLocalData}>
                清除所有本機資料
              </button>
            ) : (
              <button className="btn btn-ghost" type="button" onClick={onDismissSaveFailure} aria-label="暫時關閉儲存失敗提示">
                暫時關閉
              </button>
            )}
          </div>
        </section>
      ) : null}

      {updateBanner}

      <PlannerTabs tabs={tabs} activeTab={activeTab} onChange={onTabChange} />

      <div className="app-shell__main">
        <div className="app-shell__content" inert={loadFailed}>
          {children}
        </div>

        <footer className="app-shell__legal-footer" aria-label="網站權利聲明">
          <div className="app-shell__legal-copy">
            <p className="app-shell__legal-copyright">© 2026 Jeremy. All rights reserved.</p>
            <p className="app-shell__legal-rights">
              本網站之程式碼、介面設計、文字內容、圖示、流程設計與相關素材，除另有標示外，均由網站作者保有相關權利。未經授權，不得重製、改作、散布、公開傳輸或作為商業用途。
            </p>
          </div>
          <nav className="app-shell__legal-links" aria-label="法律資訊">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => handleOpenLegalDialog('terms')}
            >
              使用條款
            </button>
            <span aria-hidden="true">｜</span>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => handleOpenLegalDialog('privacy')}
            >
              隱私權說明
            </button>
          </nav>
        </footer>
      </div>
      {legalDialog ? (
        <LegalNoticeDialog
          notice={LEGAL_NOTICES[legalDialog]}
          onClose={() => setLegalDialog(null)}
        />
      ) : null}
    </div>
  );
}

function describeConflict({ reason, recovered }) {
  if (reason === 'deleted') {
    return recovered
      ? {
          title: '上次未儲存的變更，所屬活動已刪除',
          message: '畫面上是上次離開前尚未儲存的內容。需要保留請按「另存為新活動」，不需要請按「捨棄這份內容」。',
        }
      : {
          title: '這個活動已在其他分頁刪除',
          message: '這個分頁已停止自動儲存，也不會把刪除的活動加回去。畫面上的內容還在，需要保留請按「另存為新活動」。',
        };
  }
  return recovered
    ? {
        title: '上次未儲存的變更與目前資料衝突',
        message: '離開前有變更來不及儲存，之後這個活動又有較新的內容。畫面上是那份未儲存的變更：「載入最新版」會放棄它；「另存為新活動」會另外保存。',
      }
    : {
        title: '其他分頁已更新這個活動',
        message: '為了不蓋掉另一邊的資料，這個分頁已停止自動儲存，畫面上的內容還在。「載入最新版」會放棄這個分頁尚未儲存的變更；「另存為新活動」會把畫面上的內容另外保存。',
      };
}

function LegalNoticeDialog({ notice, onClose }) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    const previousActiveElement = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (previousActiveElement instanceof HTMLElement) {
        previousActiveElement.focus({ preventScroll: true });
      }
    };
  }, []);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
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

  const handleBackdropPointerDown = (event) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="app-shell__legal-dialog"
      role="presentation"
      onKeyDown={handleKeyDown}
      onPointerDown={handleBackdropPointerDown}
    >
      <section
        ref={panelRef}
        className="app-shell__legal-dialog-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <header className="app-shell__legal-dialog-header">
          <div>
            <p className="app-shell__legal-dialog-kicker">法律資訊</p>
            <h2 id={titleId}>{notice.title}</h2>
          </div>
        </header>

        <div id={descId} className="app-shell__legal-dialog-body">
          {notice.paragraphs.map(paragraph => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>

        <footer className="app-shell__legal-dialog-footer">
          <button ref={closeRef} className="btn btn-secondary" type="button" onClick={onClose}>
            關閉
          </button>
        </footer>
      </section>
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
