import { useState } from 'react';
import { getCategoryVisual } from '../utils/constants';
import { formatGuestSourceLabel } from '../utils/guestDashboard';
import './GuestDashboard.css';

export default function GuestTable({ rows, onEditGuest, onDuplicateGuest, onDeleteGuest }) {
  const [pendingDeleteId, setPendingDeleteId] = useState(null);

  const handleDelete = (guest) => {
    if (pendingDeleteId === guest.id) {
      onDeleteGuest(guest.id);
      setPendingDeleteId(null);
      return;
    }
    setPendingDeleteId(guest.id);
  };

  if (rows.length === 0) {
    return (
      <section className="guest-table-shell" aria-label="賓客資料表">
        <div className="guest-table__empty">
          沒有符合目前搜尋或篩選條件的賓客資料。
        </div>
      </section>
    );
  }

  return (
    <section className="guest-table-shell" aria-label="賓客資料表">
      <div className="guest-table-scroll">
        <table className="guest-table">
          <thead>
            <tr>
              <th>來源 / Party</th>
              <th>分類</th>
              <th>人數</th>
              <th>座位單位</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id} className={`guest-table__row guest-table__row--${row.status}`}>
                <td>
                  <div className="guest-table__party">
                    <strong>{row.sourceName}</strong>
                    <span>{formatGuestSourceLabel(row)}</span>
                    {row.tableLabel ? <small>指定：{row.tableLabel}</small> : null}
                  </div>
                </td>
                <td>
                  <CategoryBadge category={row.category} />
                </td>
                <td>
                  <div className="guest-table__number">
                    <strong>{row.headcount}</strong>
                    <span>展開 {row.units.length} 位</span>
                  </div>
                </td>
                <td>
                  <div className="guest-table__units">
                    {row.units.map(unit => (
                      <div className="guest-table__unit" key={unit.id}>
                        <span>
                          <strong>{unit.name}</strong>
                          <small>{unit.role} ｜ {unit.tableLabel || '未分配'}</small>
                        </span>
                        <div className="guest-table__unit-actions">
                          <button type="button" onClick={() => onEditGuest(unit.guest)}>
                            編輯
                          </button>
                          <button type="button" onClick={() => onDuplicateGuest?.(unit.guest)}>
                            複製
                          </button>
                          <button
                            type="button"
                            className={pendingDeleteId === unit.id ? 'guest-table__delete guest-table__delete--confirm' : 'guest-table__delete'}
                            onClick={() => handleDelete(unit.guest)}
                          >
                            {pendingDeleteId === unit.id ? '再按刪除' : '刪除'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CategoryBadge({ category }) {
  const visual = getCategoryVisual(category);
  return (
    <span
      className="guest-table__category"
      style={{
        '--guest-category-color': visual.color,
        '--guest-category-bg': visual.background,
      }}
    >
      {visual.label}
    </span>
  );
}
