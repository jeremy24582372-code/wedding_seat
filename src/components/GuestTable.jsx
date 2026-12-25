import { useState } from 'react';
import { getCategoryVisual } from '../utils/constants';
import { formatGuestSourceLabel } from '../utils/guestDashboard';
import './GuestDashboard.css';

export default function GuestTable({ rows, selectedIds, onToggleSelected, onLocate, onEditGuest, onDuplicateGuest, onDeleteGuest }) {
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
              <th scope="col">來源 / Party</th>
              <th scope="col">分類</th>
              <th scope="col">人數</th>
              <th scope="col">座位單位</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id} className={`guest-table__row guest-table__row--${row.status}`}>
                <td className="guest-table__cell guest-table__cell--party">
                  <div className="guest-table__party">
                    <strong>{row.sourceName}</strong>
                    <span>{formatGuestSourceLabel(row)}</span>
                    {row.tableLabel ? <small>指定：{row.tableLabel}</small> : null}
                  </div>
                </td>
                <td className="guest-table__cell guest-table__cell--category">
                  <CategoryBadge category={row.category} />
                </td>
                <td className="guest-table__cell guest-table__cell--number">
                  <div className="guest-table__number">
                    <strong>{row.headcount}</strong>
                    <span>展開 {row.units.length} 位</span>
                  </div>
                </td>
                <td className="guest-table__cell guest-table__cell--units">
                  <div className="guest-table__units">
                    {row.units.map(unit => (
                      <div className="guest-table__unit" key={unit.id}>
                        <label className="guest-table__select">
                          <input
                            type="checkbox"
                            checked={selectedIds?.has(unit.id) ?? false}
                            onChange={() => onToggleSelected?.(unit.id)}
                            aria-label={`選取 ${unit.name}`}
                          />
                        </label>
                        <span>
                          <strong>{unit.name}</strong>
                          <small>{unit.role} ｜ {unit.tableLabel || '未分配'}{unit.diet ? ` ｜ ${unit.diet}` : ''}</small>
                        </span>
                        <div className="guest-table__unit-actions">
                          <button
                            type="button"
                            aria-label={`在座位圖查看 ${unit.name}`}
                            onClick={() => onLocate?.({ guestId: unit.id })}
                          >
                            座位
                          </button>
                          <button
                            type="button"
                            aria-label={`編輯 ${unit.name}`}
                            onClick={() => onEditGuest(unit.guest)}
                          >
                            編輯
                          </button>
                          <button
                            type="button"
                            aria-label={`複製 ${unit.name}`}
                            onClick={() => onDuplicateGuest?.(unit.guest)}
                          >
                            複製
                          </button>
                          <button
                            type="button"
                            className={pendingDeleteId === unit.id ? 'guest-table__delete guest-table__delete--confirm' : 'guest-table__delete'}
                            aria-label={pendingDeleteId === unit.id ? `確認刪除 ${unit.name}` : `刪除 ${unit.name}`}
                            onClick={() => handleDelete(unit.guest)}
                          >
                            {pendingDeleteId === unit.id ? '再按刪除' : '刪除'}
                          </button>
                        </div>
                      </div>
                    ))}
                    {row.hiddenUnits > 0 ? (
                      <p className="guest-table__hidden-units">另有 {row.hiddenUnits} 位不符合篩選</p>
                    ) : null}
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
