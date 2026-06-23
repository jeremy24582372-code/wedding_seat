import { useState, useMemo, useCallback } from 'react';
import GuestCard from './GuestCard';
import './UnassignedPool.css';
import { buildCategoryOptions, normalizeCategory, normalizeTableCapacity } from '../utils/constants';
import { useDroppable } from '@dnd-kit/core';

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
  lockedAssignments = {},
  tables = [],
  onEdit,
  onDelete,
  onBatchMove,
  toast,
}) {
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [batchTarget, setBatchTarget] = useState('');
  const [quickAssignTarget, setQuickAssignTarget] = useState('');

  // This zone is always droppable (moving guests back to unassigned)
  const { setNodeRef, isOver } = useDroppable({
    id: 'unassigned-pool',
    data: { tableId: null },
  });

  const unassignedGuests = useMemo(() => {
    return unassignedIds
      .map(id => guests.find(g => g.id === id))
      .filter(Boolean)
      .filter(g => {
        const matchSearch = g.name.includes(search) || (g.diet ?? '').includes(search);
        const matchCat = filterCat ? normalizeCategory(g.category) === filterCat : true;
        return matchSearch && matchCat;
      });
  }, [guests, unassignedIds, search, filterCat]);

  const categoryOptions = useMemo(() => buildCategoryOptions(guests), [guests]);
  const visiblePartyCount = useMemo(() => {
    return new Set(unassignedGuests.map(g => g.partyId).filter(Boolean)).size;
  }, [unassignedGuests]);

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
    if (result.failed > 0) {
      toast?.error(`${result.failed} 位未能分配：${result.reason ?? '桌次已滿'}`);
    }
    // Clean up selection
    setSelectedIds(new Set());
    setBatchTarget('');
    if (result.moved > 0 && result.failed === 0) {
      setSelectMode(false);
    }
  }, [batchTarget, selectedIds, onBatchMove, toast]);

  const selectedCount = selectedIds.size;

  // Keyboard: assign focused guest via Enter
  const handleGuestKeyDown = useCallback((e, guestId) => {
    if (selectMode) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleSelect(guestId, e);
      }
      return;
    }
    if (e.key === 'Enter' && quickAssignTarget && onBatchMove) {
      e.preventDefault();
      const result = onBatchMove([guestId], quickAssignTarget);
      if (result.moved > 0) {
        toast?.success(`已將賓客分配到桌次`);
      } else {
        toast?.error(result.reason ?? '桌次已滿');
      }
    }
    // Arrow key navigation within the list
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
  }, [selectMode, quickAssignTarget, onBatchMove, toast, toggleSelect]);

  return (
    <aside className="unassigned-pool">
      {/* Title */}
      <div className="unassigned-pool__header">
        <div>
          <h2 className="unassigned-pool__title">未分配座位</h2>
          <p className="unassigned-pool__subtitle">
            可拖曳到空座，也可拖回此區取消安排
            {visiblePartyCount > 0 ? ` · 目前顯示 ${visiblePartyCount} 組同行` : ''}
          </p>
        </div>
        <span className="unassigned-pool__count" aria-label={`${unassignedIds.length} 位未分配`}>
          {unassignedIds.length} 位
        </span>
      </div>

      {/* Filters */}
      <div className="unassigned-pool__filters">
        <input
          className="unassigned-pool__search"
          type="text"
          placeholder="搜尋姓名或飲食需求…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="搜尋賓客"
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

      {/* Quick-assign target (always visible, for keyboard workflow) */}
      {!selectMode && unassignedGuests.length > 0 && (
        <div className="unassigned-pool__quick-assign">
          <label className="unassigned-pool__quick-label">Enter 鍵快速分配到</label>
          <select
            className="unassigned-pool__quick-target"
            value={quickAssignTarget}
            onChange={e => setQuickAssignTarget(e.target.value)}
            aria-label="快速分配目標桌次"
          >
            <option value="">（未選擇）</option>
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
        </div>
      )}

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
            disabled={!batchTarget}
            title={batchTarget ? `將 ${selectedCount} 位賓客分配到選取的桌次` : '請先選擇目標桌次'}
          >
            分配 {selectedCount} 位
          </button>
        </div>
      )}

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
              : '沒有符合條件的賓客'}
          </div>
        ) : (
          <div className="unassigned-pool__list">
            {unassignedGuests.map(guest => (
              <div
                key={guest.id}
                className={`unassigned-pool__item${selectMode ? ' unassigned-pool__item--selectable' : ''}${selectedIds.has(guest.id) ? ' unassigned-pool__item--selected' : ''}`}
                onClick={selectMode ? (e) => toggleSelect(guest.id, e) : undefined}
                onKeyDown={(e) => handleGuestKeyDown(e, guest.id)}
                tabIndex={0}
                role="option"
                aria-selected={selectedIds.has(guest.id) || undefined}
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
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
