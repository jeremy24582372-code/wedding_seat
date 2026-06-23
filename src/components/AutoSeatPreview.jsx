import AutoSeatCanvasPreview from './AutoSeatCanvasPreview';

export default function AutoSeatPreview({ preview, canvasWidth, canvasHeight }) {
  if (!preview) {
    return (
      <section className="auto-seat-preview auto-seat-preview--empty" aria-label="自動排座預覽">
        <div className="auto-seat-preview__empty-canvas" aria-hidden="true">
          <span className="auto-seat-preview__empty-stage" />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div>
          <h3>套用後座位圖會顯示在這裡</h3>
          <p>調整規則後按「產生預覽」，系統會先呈現桌位與座位分布，不會直接改動正式座位。</p>
        </div>
      </section>
    );
  }

  const { summary, moves, createdTables, blocked } = preview;

  return (
    <section className="auto-seat-preview" aria-label="自動排座預覽">
      <div className="auto-seat-preview__summary" aria-label="預覽摘要">
        <Metric label="建議安排" value={summary.candidateMoveCount} note="位" />
        <Metric label="新增桌次" value={summary.createdTableCount} note="張" />
        <Metric label="無法安排" value={summary.blockedCount} note="項" />
        <Metric label="套用後未分配" value={summary.unassignedAfterCount} note="位" />
      </div>

      <div className="auto-seat-preview__canvas-section">
        <header className="auto-seat-preview__canvas-header">
          <div>
            <h3>套用後座位圖</h3>
            <p>唯讀預覽，正式座位尚未變更。</p>
          </div>
          <span>預覽</span>
        </header>
        <AutoSeatCanvasPreview
          preview={preview}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
        />
      </div>

      <div className="auto-seat-preview__support">
        {createdTables.length > 0 && (
          <div className="auto-seat-preview__created">
            <strong>預計新增桌次</strong>
            <div className="auto-seat-preview__chips">
              {createdTables.map(table => (
                <span key={table.id}>{table.label}</span>
              ))}
            </div>
          </div>
        )}

        {blocked.length > 0 && (
          <details className="auto-seat-preview__details auto-seat-preview__details--warning" open>
            <summary>無法安排原因（{blocked.length}）</summary>
            <ul className="auto-seat-preview__blocked-list">
              {blocked.map(item => (
                <li key={item.id}>
                  <strong>{item.sourceName}</strong>
                  <span>{item.reason}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <details className="auto-seat-preview__details">
          <summary>查看建議移動明細（{moves.length}）</summary>
          {moves.length === 0 ? (
            <p className="auto-seat-preview__muted">目前沒有需要移動的座位。</p>
          ) : (
            <ul className="auto-seat-preview__move-list">
              {moves.map(move => (
                <li key={move.guestId}>
                  <strong>{move.guestName}</strong>
                  <span>{move.fromTableLabel} → {move.toTableLabel}</span>
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>
    </section>
  );
}

function Metric({ label, value, note }) {
  return (
    <article className="auto-seat-preview__metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}
