import { useDeferredValue, useMemo, useState } from 'react';
import GuestTable from './GuestTable';
import MetricRail from './MetricRail';
import PageHeader from './PageHeader';
import { buildImportNotices } from '../hooks/useGuestImportFlow';
import { buildCategoryOptions, normalizeCategory } from '../utils/constants';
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
}) {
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

  const visibleRows = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return model.rows.filter(row => {
      const matchSearch = query ? row.searchText.includes(query) : true;
      const matchCategory = categoryFilter ? normalizeCategory(row.category) === categoryFilter : true;
      return matchSearch && matchCategory;
    });
  }, [model.rows, deferredSearch, categoryFilter]);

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

      <GuestTable
        rows={visibleRows}
        onEditGuest={onEditGuest}
        onDuplicateGuest={onDuplicateGuest}
        onDeleteGuest={onDeleteGuest}
      />
    </main>
  );
}
