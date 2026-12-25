import { useDeferredValue, useMemo, useState } from 'react';
import GuestTable from './GuestTable';
import MetricRail from './MetricRail';
import PageHeader from './PageHeader';
import { buildImportNotices } from '../hooks/useGuestImportFlow';
import { buildCategoryOptions, normalizeCategory, normalizeTableCapacity } from '../utils/constants';
import { describeBatchPlan, planBatchAssignment } from '../utils/batchAssignment';
import { getSpecialDiet } from '../utils/venueReports';
import { buildGuestDashboardModel, summarizePartySourceLabel } from '../utils/guestDashboard';
import './GuestDashboard.css';

export default function GuestDashboard({
  state,
  stats,
  importSummary,
  importLoading,
  onImport,
  onOpenAddGuest,
  onGoToSeats,
  onEditGuest,
  onDuplicateGuest,
  onDeleteGuest,
  onBatchMove,
  onLocate,
  toast,
}) {
  const [assignmentFilter, setAssignmentFilter] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [dietFilter, setDietFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [batchTarget, setBatchTarget] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const deferredSearch = useDeferredValue(search);

  const model = useMemo(
    () => buildGuestDashboardModel(state, importSummary),
    [state, importSummary]
  );
  const sourceNote = useMemo(
    () => summarizePartySourceLabel(state.partyRows, importSummary?.sourceType),
    [state.partyRows, importSummary?.sourceType]
  );
  const importNotices = useMemo(() => buildImportNotices(importSummary), [importSummary]);
  const categoryOptions = useMemo(() => buildCategoryOptions(state.guests), [state.guests]);

  // A table that has since been removed must not keep filtering.
  const activeTableFilter = state.tables.some(table => table.id === tableFilter) ? tableFilter : '';
  const unitFiltering = Boolean(assignmentFilter || activeTableFilter || dietFilter);

  const visibleRows = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    const matchesUnit = unit => {
      if (assignmentFilter && (assignmentFilter === 'assigned') !== Boolean(unit.tableId)) return false;
      if (activeTableFilter && unit.tableId !== activeTableFilter) return false;
      if (!dietFilter) return true;
      const diet = getSpecialDiet(unit);
      if (dietFilter === 'special') return Boolean(diet);
      if (dietFilter === 'none') return !diet;
      return `diet:${diet}` === dietFilter;
    };

    return model.rows
      .filter(row => {
        const matchSearch = query ? row.searchText.includes(query) : true;
        const matchCategory = categoryFilter ? normalizeCategory(row.category) === categoryFilter : true;
        return matchSearch && matchCategory;
      })
      .map(row => {
        const units = unitFiltering ? row.units.filter(matchesUnit) : row.units;
        return { ...row, units, hiddenUnits: row.units.length - units.length };
      })
      .filter(row => row.units.length > 0 || !unitFiltering);
  }, [model.rows, deferredSearch, categoryFilter, assignmentFilter, activeTableFilter, dietFilter, unitFiltering]);

  const dietOptions = useMemo(
    () => [...new Set(state.guests.map(getSpecialDiet).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hant')),
    [state.guests]
  );
  const visibleIds = useMemo(() => visibleRows.flatMap(row => row.units.map(unit => unit.id)), [visibleRows]);
  // Deleted guests drop out of the selection on their own.
  const selected = useMemo(() => {
    const existing = new Set(state.guests.map(guest => guest.id));
    return new Set([...selectedIds].filter(id => existing.has(id)));
  }, [selectedIds, state.guests]);
  const hiddenSelected = useMemo(() => {
    const visible = new Set(visibleIds);
    return [...selected].filter(id => !visible.has(id)).length;
  }, [selected, visibleIds]);
  const batchPlan = batchTarget && selected.size > 0
    ? planBatchAssignment(state, [...selected], batchTarget)
    : null;

  const toggleSelected = id => {
    setSelectedIds(current => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const applyBatch = () => {
    const result = onBatchMove([...selected], batchTarget);
    if (result.moved === 0) {
      toast?.error(result.reason ?? '沒有可分配的賓客');
      return;
    }
    toast?.success(`已將 ${result.moved} 位賓客安排到${batchPlan?.tableLabel ?? '桌次'}，可在座位圖按撤銷`);
    setSelectedIds(new Set());
    setBatchTarget('');
  };

  return (
    <main className="guest-dashboard" aria-label="賓客管理">
      <PageHeader
        title="賓客管理"
        description="搜尋與維護來源列、同行座位及目前桌次安排。"
        status={`顯示 ${visibleRows.length} / ${model.rows.length} 筆`}
        actions={(
          <button className="btn btn-secondary" type="button" onClick={onGoToSeats}>
            座位圖
          </button>
        )}
      />

      {importNotices.length > 0 ? (
        <section className="guest-dashboard__import-notice" aria-label="最近一次匯入結果">
          <h2>最近一次匯入：需要確認</h2>
          <dl>
            {importNotices.map(notice => (
              <div key={notice.id}>
                <dt>{notice.label}</dt>
                <dd>{notice.detail}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <MetricRail
        label="賓客統計"
        metrics={[
          { label: '來源筆數', value: stats.partyTotal, note: sourceNote },
          { label: '實際人數', value: stats.seatTotal, note: '展開後座位需求' },
          { label: '已分配', value: stats.assignedSeats, note: `${stats.seatTotal > 0 ? Math.round((stats.assignedSeats / stats.seatTotal) * 100) : 0}% 完成`, tone: 'accent' },
          { label: '未分配', value: stats.unassignedSeats, note: '需進座位圖處理', tone: stats.unassignedSeats > 0 ? 'warning' : undefined },
        ]}
      />

      <section className="guest-dashboard__filters" aria-label="賓客篩選">
        <label className="guest-dashboard__search-field">
          <span>搜尋</span>
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="姓名、桌次、飲食或同行角色"
          />
        </label>
        <label className="guest-dashboard__category-field">
          <span>分類</span>
          <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
            <option value="">全部分類</option>
            {categoryOptions.map(category => (
              <option key={category.id} value={category.id}>{category.label}</option>
            ))}
          </select>
        </label>
        <div className="guest-dashboard__filter-result" aria-live="polite">
          顯示 {visibleRows.length} / {model.rows.length} 筆
        </div>
        <div className="guest-dashboard__command-actions">
          <button className="btn btn-secondary" type="button" onClick={onImport} disabled={importLoading}>
            {importLoading ? '匯入中' : '匯入賓客'}
          </button>
          <button className="btn btn-primary" type="button" onClick={onOpenAddGuest}>
            新增賓客
          </button>
        </div>
      </section>

      <section className="guest-dashboard__seat-filters" aria-label="座位與飲食篩選">
        <label>
          <span>安排狀態</span>
          <select value={assignmentFilter} onChange={event => setAssignmentFilter(event.target.value)}>
            <option value="">全部</option>
            <option value="assigned">已分配</option>
            <option value="unassigned">未分配</option>
          </select>
        </label>
        <label>
          <span>桌次</span>
          <select value={activeTableFilter} onChange={event => setTableFilter(event.target.value)}>
            <option value="">全部桌次</option>
            {state.tables.map(table => (
              <option key={table.id} value={table.id}>{table.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>飲食</span>
          <select value={dietFilter} onChange={event => setDietFilter(event.target.value)}>
            <option value="">全部</option>
            <option value="special">有特殊飲食</option>
            <option value="none">無特殊飲食</option>
            {dietOptions.map(diet => (
              <option key={diet} value={`diet:${diet}`}>{diet}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="guest-dashboard__batch" aria-label="批次安排">
        <div className="guest-dashboard__batch-controls">
          <strong>已選 {selected.size} 位</strong>
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => setSelectedIds(current => new Set([...current, ...visibleIds]))}
            disabled={visibleIds.length === 0}
          >
            全選目前顯示的 {visibleIds.length} 位
          </button>
          <button className="btn btn-secondary" type="button" onClick={() => setSelectedIds(new Set())} disabled={selected.size === 0}>
            清除選取
          </button>
          <select
            aria-label="批次安排的目標桌次"
            value={batchTarget}
            onChange={event => setBatchTarget(event.target.value)}
          >
            <option value="">安排到…</option>
            {state.tables.map(table => (
              <option key={table.id} value={table.id}>
                {table.label}（空 {Math.max(0, normalizeTableCapacity(table.seats) - table.guestIds.filter(Boolean).length)} 位）
              </option>
            ))}
          </select>
          <button className="btn btn-primary" type="button" onClick={applyBatch} disabled={!batchPlan?.canApply}>
            安排 {batchPlan ? batchPlan.movers.length : selected.size} 位
          </button>
        </div>
        <p role="status" className={batchPlan && !batchPlan.fits ? 'guest-dashboard__batch-blocked' : undefined}>
          {batchPlan
            ? describeBatchPlan(batchPlan)
            : selected.size > 0 ? '選擇目標桌次後，會先顯示放得下幾位。' : '勾選賓客後，可一次安排到同一桌。'}
          {hiddenSelected > 0 ? `（已選的賓客中有 ${hiddenSelected} 位不在目前的篩選結果內）` : ''}
        </p>
      </section>

      <GuestTable
        rows={visibleRows}
        selectedIds={selected}
        onToggleSelected={toggleSelected}
        onLocate={onLocate}
        onEditGuest={onEditGuest}
        onDuplicateGuest={onDuplicateGuest}
        onDeleteGuest={onDeleteGuest}
      />
    </main>
  );
}
