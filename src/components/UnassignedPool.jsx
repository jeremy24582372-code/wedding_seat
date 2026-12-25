import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import GuestCard from './GuestCard';
import './UnassignedPool.css';
import { buildCategoryOptions, normalizeCategory, normalizeTableCapacity } from '../utils/constants';
import { useDroppable } from '@dnd-kit/core';
import { describeBatchPlan, planBatchAssignment } from '../utils/batchAssignment';

/**
 * Sidebar panel: staging area for unassigned guests.
 * Props:
 *   guests            — Guest[] (all guests)
 *   unassignedIds     — string[] (IDs of unassigned guests)
 *   tables            — Table[] (for batch assignment target)
 *   onBatchMove       — (guestIds, tableId) => { moved, failed, reason? }
 *   toast             — toast controller for success/error messages
 */
export default function UnassignedPool({
  guests,
  unassignedIds,
  guestGroups = [],
  lockedAssignments = {},
  tables = [],
  onEdit,
  onDelete,
  onBatchMove,
  toast,
  collapsed = false,
  onToggleCollapse,
  onLocate,
  foundGuestId = null,
}) {
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [batchTarget, setBatchTarget] = useState('');


  // This zone is always droppable (moving guests back to unassigned)
  const { setNodeRef, isOver } = useDroppable({
    id: 'unassigned-pool',
    data: { tableId: null },
  });

  const groupTextByGuestId = useMemo(() => {
    const map = new Map();
    (guestGroups ?? []).forEach(group => {
      const groupName = String(group?.name ?? '').trim();
      if (!groupName) return;
      (group.guestIds ?? []).forEach(guestId => {
        const current = map.get(guestId);
        map.set(guestId, current ? `${current} ${groupName}` : groupName);
      });
    });
    return map;
  }, [guestGroups]);

  const unassignedGuests = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('zh-Hant');
    return unassignedIds
      .map(id => guests.find(g => g.id === id))
      .filter(Boolean)
      .filter(g => {
        const searchableText = `${g.name ?? ''} ${groupTextByGuestId.get(g.id) ?? ''}`
          .toLocaleLowerCase('zh-Hant');
        const matchSearch = normalizedSearch ? searchableText.includes(normalizedSearch) : true;
        const matchCat = filterCat ? normalizeCategory(g.category) === filterCat : true;
        return matchSearch && matchCat;
      });
  }, [guests, groupTextByGuestId, unassignedIds, search, filterCat]);

  const categoryOptions = useMemo(() => buildCategoryOptions(guests), [guests]);


  // Seated guests only appear while searching, so one search finds anyone.
  const seatedMatches = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('zh-Hant');
    if (!normalizedSearch) return [];
    const guestById = new Map(guests.map(guest => [guest.id, guest]));
    return tables.flatMap(table => (table.guestIds ?? []).map(id => ({ guest: guestById.get(id), table })))
      .filter(({ guest }) => guest
        && `${guest.name ?? ''} ${groupTextByGuestId.get(guest.id) ?? ''}`.toLocaleLowerCase('zh-Hant').includes(normalizedSearch)
        && (!filterCat || normalizeCategory(guest.category) === filterCat));
  }, [filterCat, groupTextByGuestId, guests, search, tables]);

  const listRef = useRef(null);
  useEffect(() => {
    if (!foundGuestId) return;
    listRef.current?.querySelector('.unassigned-pool__item--found')
      ?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [foundGuestId, collapsed]);

  const batchPlan = useMemo(
    () => (batchTarget && selectedIds.size > 0
      ? planBatchAssignment({ guests, tables, lockedAssignments, guestGroups }, Array.from(selectedIds), batchTarget)
      : null),
    [batchTarget, guestGroups, guests, lockedAssignments, selectedIds, tables]
  );

  // Available tables for batch assignment (not full)
  const availableTables = useMemo(() => {
    return tables.filter(t => t.guestIds.filter(Boolean).length < normalizeTableCapacity(t.seats));
  }, [tables]);

  // Toggle a guest's selection
  const toggleSelect = useCallback((guestId, event) => {
    if (!selectMode) return;
    event?.stopPropagation?.();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(guestId)) next.delete(guestId);
      else next.add(guestId);
      return next;
    });
  }, [selectMode]);

  // Select all visible guests
  const selectAll = useCallback(() => {
    setSelectedIds(new Set(unassignedGuests.map(g => g.id)));
  }, [unassignedGuests]);

  // Clear selection
  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // Exit select mode
  const exitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
    setBatchTarget('');
  }, []);

  // Enter select mode
  const enterSelectMode = useCallback(() => {
    setSelectMode(true);
  }, []);

  // Execute batch assignment
  const handleBatchAssign = useCallback(() => {
    if (!batchTarget || selectedIds.size === 0 || !onBatchMove) return;
    const result = onBatchMove(Array.from(selectedIds), batchTarget);
    if (result.moved > 0) {
      toast?.success(`已將 ${result.moved} 位賓客分配到桌次`);
    }
    if (result.moved === 0) {
      // Nothing was applied: keep the selection so it can be adjusted.
      toast?.error(result.reason ?? '沒有可分配的賓客');
      return;
    }
    setSelectedIds(new Set());
    setBatchTarget('');
    setSelectMode(false);
  }, [batchTarget, selectedIds, onBatchMove, toast]);

  const selectedCount = selectedIds.size;

  // Keyboard navigation within the list
  const handleGuestKeyDown = useCallback((e, guestId) => {
    if (e.target !== e.currentTarget) return;
    if (selectMode) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleSelect(guestId, e);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = e.currentTarget.nextElementSibling;
      if (next) next.focus();
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = e.currentTarget.previousElementSibling;
      if (prev) prev.focus();
    }
  }, [selectMode, toggleSelect]);

  // Collapsed strip — shows expand button and vertical title
  if (collapsed) {
    return (
      <aside className="unassigned-pool unassigned-pool--collapsed">
        <button
          className="unassigned-pool__expand-btn"
          onClick={onToggleCollapse}
          title="展開未分配座位面板"
          aria-label="展開未分配座位面板"
          aria-expanded={false}
        >
          ›
        </button>
        <span className="unassigned-pool__collapsed-label">未分配座位</span>
      </aside>
    );
  }

  return (
    <aside className="unassigned-pool">
      {/* Title */}
      <div className="unassigned-pool__header">
        <div>
          <h2 className="unassigned-pool__title">未分配座位</h2>

        </div>
        <div className="unassigned-pool__header-right">
          <span className="unassigned-pool__count" aria-label={`${unassignedIds.length} 位未分配`}>
            {unassignedIds.length} 位
          </span>
          <button
            className="unassigned-pool__collapse-btn"
            onClick={onToggleCollapse}
            title="收合未分配座位面板"
            aria-label="收合未分配座位面板"
            aria-expanded={true}
          >
            ‹
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="unassigned-pool__filters">
        <input
          className="unassigned-pool__search"
          type="text"
          placeholder="搜尋姓名或群組（含已入座）…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="搜尋姓名或群組"
        />
        <select
          className="unassigned-pool__cat-filter"
          value={filterCat}
          onChange={e => setFilterCat(e.target.value)}
          aria-label="篩選分類"
        >
          <option value="">全部分類</option>
          {categoryOptions.map(cat => (
            <option key={cat.id} value={cat.id}>{cat.label}</option>
          ))}
        </select>
      </div>

      {/* Select mode toolbar */}
      <div className="unassigned-pool__select-bar">
        {!selectMode ? (
          <button
            className="btn btn-secondary unassigned-pool__select-toggle"
            onClick={enterSelectMode}
            disabled={unassignedGuests.length === 0}
            title="進入多選模式，批次分配賓客到桌次"
          >
            ☑ 多選
          </button>
        ) : (
          <div className="unassigned-pool__select-actions">
            <span className="unassigned-pool__select-count">
              已選 <b>{selectedCount}</b> 位
            </span>
            <button
              className="btn btn-secondary unassigned-pool__select-btn"
              onClick={selectAll}
              title="全選目前顯示的賓客"
            >全選</button>
            <button
              className="btn btn-secondary unassigned-pool__select-btn"
              onClick={clearSelection}
              disabled={selectedCount === 0}
            >清除</button>
            <button
              className="btn btn-secondary unassigned-pool__select-btn"
              onClick={exitSelectMode}
            >取消</button>
          </div>
        )}
      </div>



      {/* Batch assignment controls — visible when in select mode and items selected */}
      {selectMode && selectedCount > 0 && (
        <div className="unassigned-pool__batch-bar">
          <select
            className="unassigned-pool__batch-target"
            value={batchTarget}
            onChange={e => setBatchTarget(e.target.value)}
            aria-label="選擇目標桌次"
          >
            <option value="">分配到…</option>
            {availableTables.map(t => {
              const filled = t.guestIds.filter(Boolean).length;
              const available = normalizeTableCapacity(t.seats) - filled;
              return (
                <option key={t.id} value={t.id}>
                  {t.label}（空 {available} 位）
                </option>
              );
            })}
          </select>
          <button
            className="btn btn-primary unassigned-pool__batch-btn"
            onClick={handleBatchAssign}
            disabled={!batchPlan?.canApply}
            title={batchPlan ? describeBatchPlan(batchPlan) : '請先選擇目標桌次'}
          >
            分配 {batchPlan ? batchPlan.movers.length : selectedCount} 位
          </button>
        </div>
      )}
      {batchPlan ? (
        <p className={`unassigned-pool__batch-status${batchPlan.fits ? '' : ' unassigned-pool__batch-status--blocked'}`} role="status">
          {describeBatchPlan(batchPlan)}
        </p>
      ) : null}

      {/* Drop zone + guest list */}
      <div
        ref={setNodeRef}
        className={`unassigned-pool__body ${isOver ? 'unassigned-pool__body--drop-active' : ''}`}
        id="unassigned-drop-zone"
      >
        {unassignedGuests.length === 0 ? (
          <div className="unassigned-pool__empty">
            {unassignedIds.length === 0
              ? '所有座位需求已分配桌次'
              : '未分配名單中沒有符合條件的賓客'}
          </div>
        ) : (
          <div className="unassigned-pool__list" ref={listRef}>
            {unassignedGuests.map(guest => (
              <UnassignedGuestItem
                key={guest.id}
                guest={guest}
                selectMode={selectMode}
                selected={selectedIds.has(guest.id)}
                found={guest.id === foundGuestId}
                onToggleSelect={toggleSelect}
                onKeyDown={handleGuestKeyDown}
              >
                {selectMode && (
                  <span
                    className={`unassigned-pool__checkbox${selectedIds.has(guest.id) ? ' unassigned-pool__checkbox--checked' : ''}`}
                    aria-hidden="true"
                  >
                    {selectedIds.has(guest.id) ? '☑' : '☐'}
                  </span>
                )}
                <GuestCard
                  guest={guest}
                  onRemove={undefined} // already unassigned, no remove action
                  onEdit={selectMode ? undefined : onEdit}
                  onDelete={selectMode ? undefined : onDelete}
                  locked={Boolean(lockedAssignments?.[guest.id])}
                  surfaceDraggable={!selectMode}
                  dragDisabled={selectMode}
                />
              </UnassignedGuestItem>
            ))}
          </div>
        )}

        {seatedMatches.length > 0 ? (
          <section className="unassigned-pool__seated" aria-label="已入座的搜尋結果">
            <h3>已入座（{seatedMatches.length} 位）</h3>
            <ul>
              {seatedMatches.map(({ guest, table }) => (
                <li key={guest.id}>
                  <button type="button" onClick={() => onLocate?.({ guestId: guest.id })}>
                    <strong>{guest.name}</strong>
                    <span>{table.label}・查看座位</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </aside>
  );
}

function UnassignedGuestItem({
  guest,
  selectMode,
  selected,
  found,
  onToggleSelect,
  onKeyDown,
  children,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `unassigned-item:${guest.id}`,
    data: {
      tableId: null,
      unassignedGuestId: guest.id,
    },
  });

  return (
    <div
      ref={setNodeRef}
      className={`unassigned-pool__item${selectMode ? ' unassigned-pool__item--selectable' : ''}${selected ? ' unassigned-pool__item--selected' : ''}${isOver ? ' unassigned-pool__item--drop-target' : ''}${found ? ' unassigned-pool__item--found' : ''}`}
      onClick={selectMode ? (event) => onToggleSelect(guest.id, event) : undefined}
      onKeyDown={(event) => onKeyDown(event, guest.id)}
      tabIndex={0}
      role="option"
      aria-selected={selected || undefined}
    >
      {children}
    </div>
  );
}
