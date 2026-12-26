export default function AppLoadingShell() {
  return (
    <div className="fb-loading" role="status" aria-label="載入中">
      <div className="fb-loading__shell" aria-hidden="true">
        <header className="fb-loading__header">
          <span className="fb-loading__brand-mark" />
          <div className="fb-loading__brand-copy">
            <span />
            <strong />
          </div>
          <span className="fb-loading__save" />
          <span className="fb-loading__connection" />
        </header>
        <nav className="fb-loading__tabs">
          <span />
          <span />
          <span />
          <span />
        </nav>
        <main className="fb-loading__content">
          <div className="fb-loading__title">
            <strong />
            <span />
          </div>
          <div className="fb-loading__metrics">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <div className="fb-loading__panels">
            <span />
            <span />
          </div>
        </main>
      </div>
      <p>正在載入本機排座資料…</p>
    </div>
  );
}
