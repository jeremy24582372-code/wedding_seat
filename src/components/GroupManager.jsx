import { useDeferredValue, useMemo, useState } from 'react';
import GroupCard from './GroupCard';
import MetricRail from './MetricRail';
import PageHeader from './PageHeader';
import {
  GROUP_PREFERENCES,
  buildGuestGroupStatsList,
  compareGuestGroupsByPriority,
  findGuestGroupConflicts,
} from '../utils/guestGroups';
import './GroupManager.css';

export default function GroupManager({
  state,
  onCreateGroup,
  onUpdateGroup,
  onAddGuestToGroup,
  onRemoveGuestFromGroup,
  onRemoveGuestGroup,
  onToggleGuestLock,
  onToggleGroupLock,
  onGoToSeats,
}) {
  const [name, setName] = useState('');
  const [preference, setPreference] = useState('same-table');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const deferredSearch = useDeferredValue(search);

  const guestById = useMemo(() => new Map(state.guests.map(guest => [guest.id, guest])), [state.guests]);
  const tableById = useMemo(() => new Map(state.tables.map(table => [table.id, table])), [state.tables]);
  const sortedGroups = useMemo(
    () => [...(state.guestGroups ?? [])].sort(compareGuestGroupsByPriority),
    [state.guestGroups]
  );
  const visibleGuests = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return state.guests.filter(guest => {
      if (!query) return true;
      const tableLabel = guest.tableId ? tableById.get(guest.tableId)?.label ?? '' : '未分配';
      return `${guest.name} ${guest.category} ${guest.diet ?? ''} ${tableLabel}`.toLowerCase().includes(query);
    });
  }, [state.guests, tableById, deferredSearch]);

  const lockedCount = Object.keys(state.lockedAssignments ?? {}).length;
  const autoGroupCount = (state.guestGroups ?? []).filter(group => group.sourcePartyId).length;
  const groupStatsById = useMemo(
    () => new Map(buildGuestGroupStatsList(state).map(item => [item.groupId, item])),
    [state]
  );
  const splitGroupCount = Array.from(groupStatsById.values()).filter(item => item.isSplit).length;
  const ruleViolationCount = Array.from(groupStatsById.values()).filter(item => item.violatesRule).length;
  const groupConflicts = useMemo(
    () => findGuestGroupConflicts(state.guestGroups ?? [], state.guests ?? []),
    [state.guestGroups, state.guests]
  );

  const toggleSelected = (guestId) => {
    setSelectedIds(prev =>
      prev.includes(guestId) ? prev.filter(id => id !== guestId) : [...prev, guestId]
    );
  };

  const handleCreate = () => {
    if (selectedIds.length === 0) return;
    onCreateGroup({
      name,
      guestIds: selectedIds,
      preference,
      notes,
    });
    setName('');
    setNotes('');
    setSelectedIds([]);
    setCreateOpen(false);
  };

  return (
    <main className="group-manager" aria-label="群組與鎖定">
      <PageHeader
        title="群組與鎖定"
        description="整理同行關係、排座偏好與不應被自動排座移動的座位。"
        status={groupConflicts.length > 0 ? `${groupConflicts.length} 項衝突待整理` : `${(state.guestGroups ?? []).length} 個群組`}
        actions={(
          <>
            <button className="btn btn-secondary" type="button" onClick={onGoToSeats}>
              座位圖
            </button>
            <button
              className={`btn ${createOpen ? 'btn-secondary' : 'btn-primary'}`}
              type="button"
              onClick={() => setCreateOpen(open => !open)}
              aria-expanded={createOpen}
            >
              {createOpen ? '收合建立表單' : '建立群組'}
            </button>
          </>
        )}
      />

      <MetricRail
        label="群組統計"
        metrics={[
          { label: '群組數', value: (state.guestGroups ?? []).length, note: `${autoGroupCount} 組由人數自動建立` },
          { label: '鎖定座位', value: lockedCount, note: '自動排座不會移動', tone: lockedCount > 0 ? 'accent' : undefined },
          { label: '拆桌群組', value: splitGroupCount, note: '已分散到多桌', tone: splitGroupCount > 0 ? 'accent' : undefined },
          { label: '規則違反', value: ruleViolationCount, note: '同桌、拆桌或避免同桌待修正', tone: ruleViolationCount > 0 ? 'warning' : undefined },
          { label: '群組衝突', value: groupConflicts.length, note: '同一賓客多重歸屬', tone: groupConflicts.length > 0 ? 'warning' : undefined },
        ]}
      />

      {groupConflicts.length > 0 && (
        <section className="group-manager__conflicts" aria-label="群組衝突">
          <div className="group-manager__section-head">
            <div>
              <h3>同一賓客出現在多個群組</h3>
              <p>請保留正確關係，移除重複歸屬。</p>
            </div>
          </div>
          <ul>
            {groupConflicts.slice(0, 6).map(conflict => (
              <li key={conflict.guestId}>
                <strong>{conflict.guestName}</strong>
                <span>{conflict.groupNames.join('、')}</span>
              </li>
            ))}
          </ul>
          {groupConflicts.length > 6 ? (
            <p>另有 {groupConflicts.length - 6} 位賓客也有群組衝突。</p>
          ) : null}
        </section>
      )}

      {createOpen && (
        <section className="group-manager__create" aria-label="建立群組">
          <div className="group-manager__section-head">
            <div>
              <h3>選取賓客建立群組</h3>
              <p>建立後可設定同桌、鄰桌或分開安排。</p>
            </div>
            <button className="btn btn-primary" type="button" onClick={handleCreate} disabled={selectedIds.length === 0}>
              建立選取群組
            </button>
          </div>
          <div className="group-manager__create-grid">
            <label>
              <span>群組名稱</span>
              <input value={name} onChange={event => setName(event.target.value)} placeholder="例如主桌家人、同事 A 桌" />
            </label>
            <label>
              <span>偏好</span>
              <select value={preference} onChange={event => setPreference(event.target.value)}>
                {GROUP_PREFERENCES.map(item => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>備註</span>
              <input value={notes} onChange={event => setNotes(event.target.value)} placeholder="選填" />
            </label>
          </div>
          <div className="group-manager__guest-picker">
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="搜尋姓名、分類、桌次或飲食"
              aria-label="搜尋可加入群組的賓客"
            />
            <div className="group-manager__guest-list">
              {visibleGuests.map(guest => (
                <label className="group-manager__guest-option" key={guest.id}>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(guest.id)}
                    onChange={() => toggleSelected(guest.id)}
                  />
                  <span>
                    <strong>{guest.name}</strong>
                    <small>{guest.category} · {guest.tableId ? tableById.get(guest.tableId)?.label : '未分配'}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="group-manager__list" aria-label="現有群組">
        {sortedGroups.length === 0 ? (
          <div className="group-manager__empty">目前沒有群組；匯入人數大於 1 的來源列後會自動建立同行群組。</div>
        ) : (
          sortedGroups.map(group => (
            <GroupCard
              key={group.id}
              group={group}
              allGuests={state.guests}
              guestById={guestById}
              tableById={tableById}
              lockedAssignments={state.lockedAssignments ?? {}}
              stats={groupStatsById.get(group.id)}
              onUpdateGroup={onUpdateGroup}
              onAddMember={onAddGuestToGroup}
              onRemoveGuest={onRemoveGuestFromGroup}
              onRemoveGroup={onRemoveGuestGroup}
              onToggleGroupLock={onToggleGroupLock}
              onToggleGuestLock={onToggleGuestLock}
            />
          ))
        )}
      </section>
    </main>
  );
}