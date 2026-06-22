import { useState } from 'react';
import PlannerTabs from './PlannerTabs';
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

  return (
    <div id="root-layout" className="app-shell">
      <header className="app-shell__header">
        <div className="app-shell__brand-block">
          <span className="app-shell__brand-mark" aria-hidden="true" />
          <div>
            <p className="app-shell__eyebrow">{formatCoupleNames(coupleNames)} Wedding Seating</p>
            <h1 className="app-shell__title">排座位幫手</h1>
          </div>
        </div>

        <div className="app-shell__status-group" aria-label="系統狀態">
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