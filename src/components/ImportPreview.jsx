import { useEffect, useRef } from 'react';

const SECTIONS = [
  {
    key: 'added',
    label: '新增',
    render: item => (
      <>
        <strong>{item.name}</strong>
        <span>{item.tableLabel}{item.diet ? `・飲食：${item.diet}` : ''}</span>
      </>
    ),
  },
  {
    key: 'updated',
    label: '更新',
    render: item => (
      <>
        <strong>{item.name}</strong>
        <span>
          {item.changes
            .map(change => `${change.field}：${change.from || '（無）'} → ${change.to || '（無）'}`)
            .join('；')}
        </span>
      </>
    ),
  },
  {
    key: 'removed',
    label: '移除',
    render: item => (
      <>
        <strong>{item.name}</strong>
        <span>原本：{item.tableLabel}</span>
      </>
    ),
  },
  {
    key: 'moved',
    label: '換桌',
    render: item => (
      <>
        <strong>{item.name}</strong>
        <span>{item.from} → {item.to}</span>
      </>
    ),
  },
];

/** The changes an import would make, shown before anything is written. */
export default function ImportPreview({ preview, sourceName, sourceRows, recalculated }) {
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const hasChanges = SECTIONS.some(section => preview[section.key].length > 0);

  return (
    <section className="import-preview" aria-label="匯入前差異預覽">
      <h3 ref={headingRef} tabIndex={-1}>匯入前確認</h3>
      <p className="import-preview__source">
        {sourceName ? `${sourceName}，` : ''}共 {sourceRows} 列。按下「確認匯入」之前，不會寫入任何資料。
      </p>

      {recalculated ? (
        <p className="import-preview__notice" role="status">
          座位資料在預覽後有變動，以下內容已重新計算，請再確認一次。
        </p>
      ) : null}

      <ul className="import-preview__counts">
        {SECTIONS.map(section => (
          <li key={section.key} data-kind={section.key}>
            <span>{section.label}</span>
            <strong>{preview[section.key].length}</strong>
          </li>
        ))}
        <li data-kind="warnings">
          <span>需留意</span>
          <strong>{preview.warnings.length}</strong>
        </li>
      </ul>

      {preview.createdTables.length > 0 ? (
        <p className="import-preview__tables">會新增桌次：{preview.createdTables.join('、')}</p>
      ) : null}

      {preview.dietPrimaryOnly.length > 0 ? (
        <div className="import-preview__group" data-kind="diet-primary-only">
          <h4>飲食僅套用到主賓（新增的同行者未套用）</h4>
          <ul>
            {preview.dietPrimaryOnly.map(item => (
              <li key={item.partyId}>
                <strong>{item.sourceName}</strong>
                <span>「{item.diet}」僅套用到主賓，{item.count} 位新增同行者未套用</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {preview.warnings.length > 0 ? (
        <div className="import-preview__group import-preview__group--warning">
          <h4>重複與衝突</h4>
          <ul>
            {preview.warnings.map(warning => (
              <li key={warning.id}>
                <strong>{warning.label}</strong>
                <span>{warning.items.join('、')}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {SECTIONS.filter(section => preview[section.key].length > 0).map(section => (
        <div key={section.key} className="import-preview__group" data-kind={section.key}>
          <h4>{section.label}（{preview[section.key].length}）</h4>
          <ul>
            {preview[section.key].map(item => <li key={item.id}>{section.render(item)}</li>)}
          </ul>
        </div>
      ))}

      {!hasChanges ? <p className="import-preview__empty">賓客名單與座位不會有任何變動。</p> : null}
    </section>
  );
}
