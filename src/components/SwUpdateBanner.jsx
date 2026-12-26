import './SwUpdateBanner.css';

export default function SwUpdateBanner({
  visible,
  source = 'waiting',
  updating,
  onApplyUpdate,
  onDismiss,
}) {
  if (!visible) return null;

  const isExternal = source === 'external';

  return (
    <aside
      className="sw-update-banner"
      role="status"
      aria-live="polite"
      aria-label="版本更新提示"
      data-sw-update-banner="true"
      data-sw-update-source={source}
    >
      <div className="sw-update-banner__copy">
        <strong className="sw-update-banner__title">有新版本可用</strong>
        <span className="sw-update-banner__desc">
          {isExternal
            ? '新版本已由其他分頁啟用，更新前會先儲存目前排座資料並重新載入。'
            : '更新前會先儲存目前排座資料，再重新載入最新版。'}
        </span>
      </div>
      <div className="sw-update-banner__actions">
        <button
          type="button"
          className="btn btn-primary sw-update-banner__btn"
          onClick={onApplyUpdate}
          disabled={updating}
        >
          {updating ? '更新中…' : '立即更新'}
        </button>
        <button
          type="button"
          className="btn btn-secondary sw-update-banner__btn"
          onClick={onDismiss}
          disabled={updating}
        >
          稍後再說
        </button>
      </div>
    </aside>
  );
}
