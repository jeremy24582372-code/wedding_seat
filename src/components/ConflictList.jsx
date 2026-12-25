import { useState } from 'react';

const ISSUES_SHOWN = 6;

function buildTargets(issue, state) {
  const tableById = new Map((state.tables ?? []).map(table => [table.id, table]));
  const guestById = new Map((state.guests ?? []).map(guest => [guest.id, guest]));

  return [
    ...(issue.tableIds ?? []).filter(id => tableById.has(id))
      .map(id => ({ key: `table:${id}`, label: tableById.get(id).label, tableId: id })),
    ...(issue.guestIds ?? []).filter(id => guestById.has(id))
      .map(id => ({ key: `guest:${id}`, label: guestById.get(id).name, guestId: id })),
  ];
}

/** Every seating conflict, each leading to the tables or guests it is about. */
export default function ConflictList({ issues, state, onLocate }) {
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState(null);
  const shown = showAll ? issues : issues.slice(0, ISSUES_SHOWN);

  return (
    <>
      <ul className="dashboard-home__conflict-list">
        {shown.map(issue => {
          const targets = buildTargets(issue, state);
          const single = targets.length === 1 ? targets[0] : null;
          const open = openId === issue.id;

          return (
            <li className={`dashboard-home__conflict dashboard-home__conflict--${issue.severity}`} key={issue.id}>
              <button
                type="button"
                className="dashboard-home__conflict-head"
                onClick={() => (single ? onLocate?.(single) : setOpenId(open ? null : issue.id))}
                aria-expanded={single ? undefined : open}
                disabled={targets.length === 0}
              >
                <strong>{issue.title}</strong>
                <span>{issue.detail}</span>
                <em>{single ? `前往${single.label}` : open ? '收合清單' : `查看 ${targets.length} 個項目`}</em>
              </button>
              {open && !single ? (
                <ul className="dashboard-home__conflict-targets" aria-label={`${issue.title}：相關桌次與賓客`}>
                  {targets.map(target => (
                    <li key={target.key}>
                      <button type="button" onClick={() => onLocate?.(target)}>{target.label}</button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
      {issues.length > ISSUES_SHOWN ? (
        <button type="button" className="btn btn-secondary dashboard-home__conflict-more" onClick={() => setShowAll(value => !value)}>
          {showAll ? `只看前 ${ISSUES_SHOWN} 項` : `查看全部 ${issues.length} 項`}
        </button>
      ) : null}
    </>
  );
}
