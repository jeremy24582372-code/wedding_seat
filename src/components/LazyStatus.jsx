import './LazyStatus.css';

/** Shown while a part of the app is still downloading, or when it could not be. */
export default function LazyStatus({ label, failed, stillFailing, onRetry, onClose }) {
  if (!failed) {
    return <div className="lazy-status" role="status">正在載入{label}…</div>;
  }

  return (
    <div className="lazy-status lazy-status--failed" role="alertdialog" aria-label={`${label}載入失敗`}>
      <p>
        {stillFailing
          ? `${label}仍無法載入，請重新整理頁面。賓客與座位資料已保存在此瀏覽器。`
          : `${label}載入失敗，請檢查網路連線後再試。若剛更新過版本，請重新整理頁面。`}
      </p>
      <div className="lazy-status__actions">
        <button type="button" className={`btn ${stillFailing ? 'btn-secondary' : 'btn-primary'}`} onClick={onRetry} autoFocus>重試</button>
        <button type="button" className={`btn ${stillFailing ? 'btn-primary' : 'btn-secondary'}`} onClick={() => window.location.reload()}>重新整理頁面</button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>關閉</button>
      </div>
    </div>
  );
}
