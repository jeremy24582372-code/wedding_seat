import { useDeferredValue, useMemo, useState } from 'react';
import GroupCard from './GroupCard';
import GroupCreatePanel from './GroupCreatePanel';
import MetricRail from './MetricRail';
import PageHeader from './PageHeader';
import { useMobileWorkspaceMode } from '../hooks/useMobileWorkspaceMode';
import {
  buildGuestGroupStatsList,
  compareGuestGroupsByPriority,
  findGuestGroupConflicts,
} from '../utils/guestGroups';
import './GroupManager.css';

const GROUP_STATUS_FILTERS = [
  { value: 'all', label: '全部狀態' },
  { value: 'pending', label: '待整理' },
  { value: 'unassigned', label: '有未分配' },
  { value: 'split', label: '已拆桌' },
  { value: 'locked', label: '已鎖定' },
];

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
  const [createOpen, setCreateOpen] = useState(false);
  const [groupSearch, setGroupSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const deferredGroupSearch = useDeferredValue(groupSearch);
  const isMobile = useMobileWorkspaceMode();

  const guestById = useMemo(() => new Map(state.guests.map(guest => [guest.id, guest])), [state.guests]);
  const tableById = useMemo(() => new Map(state.tables.map(table => [table.id, table])), [state.tables]);
  const sortedGroups = useMemo(
    () => [...(state.guestGroups ?? [])].sort(compareGuestGroupsByPriority),
    [state.guestGroups]
  );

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
  const conflictGroupIds = useMemo(
    () => new Set(groupConflicts.flatMap(conflict => conflict.groupIds)),
    [groupConflicts]
  );
  const filteredGroups = useMemo(() => {
    if (!isMobile) return sortedGroups;

    const query = deferredGroupSearch.trim().toLowerCase();
    return sortedGroups.filter(group => {
      const stats = groupStatsById.get(group.id);
      const matchesSearch = !query || `${group.name} ${group.guestIds
        .map(guestId => guestById.get(guestId)?.name ?? '')
        .join(' ')}`.toLowerCase().includes(query);

      if (!matchesSearch) return false;
      if (statusFilter === 'pending') return Boolean(stats?.violatesRule || conflictGroupIds.has(group.id));
      if (statusFilter === 'unassigned') return Boolean(stats?.unassigned > 0);
      if (statusFilter === 'split') return Boolean(stats?.isSplit);
      if (statusFilter === 'locked') return Boolean(group.locked);
      return true;
    });
  }, [
    conflictGroupIds,
    deferredGroupSearch,
    groupStatsById,
    guestById,
    isMobile,
    sortedGroups,
    statusFilter,
  ]);

  return (
    <main className="group-manager" aria-label="群組與鎖定">
      <PageHeader
        title="群組與鎖定"
        description="整理同行關係、排座偏好與不應被自動排座移動的座位。"
        status={isMobile
          ? `顯示 ${filteredGroups.length} / ${sortedGroups.length} 組`
          : groupConflicts.length > 0
            ? `${groupConflicts.length} 項衝突待整理`
            : `${sortedGroups.length} 個群組`}
        actions={!isMobile ? (
          <>
            <button className="btn btn-secondary" type="button" onClick={onGoToSeats}>
              座位圖
            </button>
            <button
              className={`btn ${createOpen ? 'btn-secondary' : 'btn-primary'}`}
              type="button"
              onClick={() => setCreateOpen(open => !open)}
              aria-expanded={createOpen}
              id="btn-create-group"
            >
              {createOpen ? '收合建立表單' : '建立群組'}
            </button>
          </>
        ) : null}
      />

      {isMobile ? (
        <section className="group-manager__filters" aria-label="搜尋與篩選群組">
          <label className="group-manager__search-field">
            <span>搜尋群組</span>
            <input
              type="search"
              value={groupSearch}
              onChange={event => setGroupSearch(event.target.value)}
              placeholder="搜尋群組或成員姓名"
            />
          </label>
          <label className="group-manager__status-field">
            <span>狀態</span>
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              {GROUP_STATUS_FILTERS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <button
            className="btn btn-primary group-manager__create-trigger"
            id="btn-create-group"
            type="button"
            onClick={() => setCreateOpen(true)}
            aria-expanded={createOpen}
          >
            建立群組
          </button>
          <span className="group-manager__filter-result" aria-live="polite">
            顯示 {filteredGroups.length} / {sortedGroups.length} 組
          </span>
        </section>
      ) : null}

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

      <GroupCreatePanel
        open={createOpen}
        isMobile={isMobile}
        guests={state.guests}
        tableById={tableById}
        onCreateGroup={onCreateGroup}
        onClose={() => setCreateOpen(false)}
      />

      <section className="group-manager__list" aria-label="現有群組">
        {sortedGroups.length === 0 ? (
          <div className="group-manager__empty">目前沒有群組；匯入人數大於 1 的來源列後會自動建立同行群組。</div>
        ) : filteredGroups.length === 0 ? (
          <div className="group-manager__empty">沒有符合搜尋或狀態篩選的群組，請調整條件後再試一次。</div>
        ) : (
          filteredGroups.map(group => (
            <GroupCard
              key={group.id}
              group={group}
              isMobile={isMobile}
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
