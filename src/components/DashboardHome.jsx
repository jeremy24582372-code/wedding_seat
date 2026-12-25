import { useMemo, useState } from 'react';
import MetricRail from './MetricRail';
import PageHeader from './PageHeader';
import ProgressSummary from './ProgressSummary';
import { useMobileWorkspaceMode } from '../hooks/useMobileWorkspaceMode';
import { buildBackupReminder } from '../utils/backupReminder';
import { analyzeSeatingConflicts } from '../utils/seatingConflicts';
import { formatCoupleNames } from '../utils/workspaceSettings';
import './DashboardHome.css';
import ConflictList from './ConflictList';

const RESTORE_POINT_LABELS = {
  clear: '還原清除前的資料',
  'large-import': '還原匯入前的資料',
  'overwrite-import': '還原覆蓋前的資料',
};

export default function DashboardHome({
  state,
  currentEvent,
  stats,
  largeImport,
  lastSaved,
  lastBackupExportedAt,
  backupChangeCount = 0,
  restorePoint,
  onRestorePoint,
  importLoading,
  onImport,
  onOpenAddGuest,
  onCreateTemplateEvent,
  onGoToSeats,
  onExportPDF,
  onExportReceptionList,
  onExportCateringList,
  onExportFloorPDF,
  onExportFloorDesignPNG,
  onExportPortableSnapshot,
  onLocate,
  onImportPortableSnapshot,
  onClearCurrentEvent,
  onClearAllLocalData,
  coupleNames,
  onCoupleNamesChange,
}) {
  const isMobile = useMobileWorkspaceMode();
  const [secondaryToolsOpen, setSecondaryToolsOpen] = useState(false);
  const [completedTasksOpen, setCompletedTasksOpen] = useState(false);
  const dashboard = useMemo(
    () => buildDashboardState(state, stats, lastSaved, lastBackupExportedAt, largeImport, backupChangeCount, currentEvent),
    [state, stats, lastSaved, lastBackupExportedAt, largeImport, backupChangeCount, currentEvent]
  );
  const backupTimeLabel = lastBackupExportedAt
    ? formatSaved(lastBackupExportedAt)
    : dashboard.backupReminder.hasActivityData ? '尚未備份' : '尚無需備份';
  const primaryAction = getPrimaryAction({
    stats,
    importLoading,
    onImport,
    onGoToSeats,
    onExportFloorPDF,
  });
  const coupleDisplayName = formatCoupleNames(coupleNames);
  const currentEventSummary = formatEventSummary(currentEvent);
  const attentionTasks = dashboard.tasks.filter(task => task.state !== 'done');
  const completedTasks = dashboard.tasks.filter(task => task.state === 'done');
  const primaryTasks = isMobile ? attentionTasks : dashboard.tasks;

  const handleCoupleNameChange = (field, value) => {
    onCoupleNamesChange?.(current => ({
      ...current,
      [field]: value,
    }));
  };

  return (
    <main className="dashboard-home" aria-label="總覽工作台">
      <PageHeader
        title="排座進度"
        description="先處理未分配與同行例外，再進入座位圖微調與匯出。"
        status={`${stats.assignedSeats}/${stats.seatTotal} 已安排`}
        actions={(
          <button className="btn btn-primary" type="button" onClick={primaryAction.onClick} disabled={primaryAction.disabled}>
            {primaryAction.label}
          </button>
        )}
      />

      <MetricRail metrics={dashboard.metrics} label="排座統計" />

      <section className="dashboard-home__local-notice" aria-label="本機資料提醒">
        <div className="dashboard-home__local-notice-copy">
          <h2>資料只保存在此瀏覽器</h2>
          <p>目前活動只存在此裝置的瀏覽器。請定期備份；清除瀏覽器資料或改用其他裝置時，可能看不到這份排座資料。</p>
          <div className="dashboard-home__local-event" aria-label="目前活動摘要">
            <strong>{currentEvent?.name ?? '未命名活動'}</strong>
            <span>{currentEventSummary}</span>
          </div>
        </div>
        <div className="dashboard-home__local-notice-actions">
          <span>{dashboard.backupReminder.shouldRemind
            ? dashboard.backupReminder.message
            : lastBackupExportedAt ? `上次備份 ${backupTimeLabel}` : backupTimeLabel}</span>
          <button className="btn btn-primary" type="button" onClick={onExportPortableSnapshot}>立即備份</button>
        </div>
      </section>

      <section
        id="dashboard-data-safety"
        className="dashboard-home__data-safety"
        aria-label="資料安全"
        hidden={isMobile && !secondaryToolsOpen}
      >
        <div className="dashboard-home__data-safety-copy">
          <h2>資料安全</h2>
          <p>備份、還原與清除資料集中在這裡，避免和日常排座操作混在一起。</p>
        </div>
        <div className="dashboard-home__data-safety-actions">
          <button className="dashboard-home__data-card" type="button" onClick={onExportPortableSnapshot}>
            <span>匯出備份</span>
            <small>搬移到其他電腦使用，可選擇加密保護</small>
          </button>
          <button className="dashboard-home__data-card" type="button" onClick={onImportPortableSnapshot}>
            <span>匯入備份</span>
            <small>匯入備份，還原資料與畫布設定</small>
          </button>
          {restorePoint ? (
            <button className="dashboard-home__data-card" type="button" onClick={onRestorePoint} data-restore-point={restorePoint.reason}>
              <span>{RESTORE_POINT_LABELS[restorePoint.reason] ?? '還原先前資料'}</span>
              <small>{formatSaved(restorePoint.createdAt)} 自動保留：{restorePoint.guestCount} 位賓客、{restorePoint.tableCount} 桌</small>
            </button>
          ) : null}
          <button className="dashboard-home__data-card dashboard-home__data-card--danger dashboard-home__danger-action" type="button" onClick={onClearCurrentEvent}>
            <span>清除目前活動資料</span>
            <small>只清除此活動，保留其他本機活動</small>
          </button>
          <button className="dashboard-home__data-card dashboard-home__data-card--danger dashboard-home__danger-action" type="button" onClick={onClearAllLocalData}>
            <span>清除所有本機資料</span>
            <small>清空此瀏覽器中的婚禮排座資料</small>
          </button>
        </div>
      </section>

      <section
        id="dashboard-templates"
        className="dashboard-home__templates"
        aria-label="活動範本"
        hidden={isMobile && !secondaryToolsOpen}
      >
        <div>
          <h2>活動範本</h2>
          <p>建立新的本機活動，之後可匯入賓客並安排座位。</p>
        </div>
        <div className="dashboard-home__template-actions">
          <button className="dashboard-home__template" type="button" onClick={() => onCreateTemplateEvent?.('wedding')}>
            <strong>婚宴</strong>
            <span>12 桌 · 每桌 10 位 · 排到座位</span>
          </button>
          <button className="dashboard-home__template" type="button" onClick={() => onCreateTemplateEvent?.('company')}>
            <strong>公司宴會</strong>
            <span>20 桌 · 每桌 12 位 · 排到座位</span>
          </button>
          <button className="dashboard-home__template" type="button" onClick={() => onCreateTemplateEvent?.('family')}>
            <strong>家族聚餐</strong>
            <span>6 桌 · 每桌 8 位 · 長桌優先</span>
          </button>
        </div>
      </section>

      <div className="dashboard-home__content-grid">
        <ProgressSummary
          assignedSeats={stats.assignedSeats}
          seatTotal={stats.seatTotal}
          tableCapacity={dashboard.tableCapacity}
        />

        <section className="dashboard-home__panel dashboard-home__panel--couple" aria-label="新人名稱設定" data-tour="newlywed-setting">
          <div className="dashboard-home__panel-head">
            <h2 className="dashboard-home__section-title">新人設定</h2>
            <div className="dashboard-home__couple-preview" aria-label="目前新人名稱">
              <small>目前顯示</small>
              <strong>{coupleDisplayName}</strong>
            </div>
          </div>
          <div className="dashboard-home__couple-fields">
            <label htmlFor="dashboard-groom-name">
              <span>新郎名稱</span>
              <input
                id="dashboard-groom-name"
                type="text"
                value={coupleNames?.groomName ?? ''}
                onChange={event => handleCoupleNameChange('groomName', event.target.value)}
                autoComplete="off"
              />
            </label>
            <label htmlFor="dashboard-bride-name">
              <span>新娘名稱</span>
              <input
                id="dashboard-bride-name"
                type="text"
                value={coupleNames?.brideName ?? ''}
                onChange={event => handleCoupleNameChange('brideName', event.target.value)}
                autoComplete="off"
              />
            </label>
          </div>
        </section>

        <section className="dashboard-home__panel dashboard-home__panel--actions" aria-label="快速操作">
          <div>
            <h2 className="dashboard-home__section-title">其他操作</h2>
          </div>
          <div className="dashboard-home__action-list">
            <button className="dashboard-home__action" type="button" onClick={onOpenAddGuest}>
              <span>新增賓客</span>
              <small>手動補一位座位需求</small>
            </button>
            <button className="dashboard-home__action" type="button" onClick={onExportFloorPDF}>
              <span>匯出桌次圖</span>
              <small>交付場地的桌位位置圖</small>
            </button>
            <button className="dashboard-home__action" type="button" onClick={onExportPDF}>
              <span>匯出座位表</span>
              <small>交付工作人員的賓客座位清單</small>
            </button>
            <button className="dashboard-home__action" type="button" onClick={onExportReceptionList}>
              <span>招待版名單</span>
              <small>依姓名排序，快速查桌次</small>
            </button>
            <button className="dashboard-home__action" type="button" onClick={onExportCateringList}>
              <span>餐廳版統計</span>
              <small>各桌人數與特殊飲食</small>
            </button>
            <button className="dashboard-home__action" type="button" onClick={onExportFloorDesignPNG}>
              <span>匯出設計圖</span>
              <small>產出可分享的婚禮桌次圖</small>
            </button>
          </div>
        </section>

        <section className="dashboard-home__panel dashboard-home__panel--conflicts" aria-label="衝突檢查">
          <div className="dashboard-home__panel-head">
            <h2 className="dashboard-home__section-title">衝突檢查</h2>
            <span className={`dashboard-home__conflict-badge dashboard-home__conflict-badge--${dashboard.conflictReport.hasBlockingIssues ? 'warning' : 'done'}`}>
              {formatConflictSummary(dashboard.conflictReport.summary)}
            </span>
          </div>
          {dashboard.conflictReport.issues.length > 0 ? (
            <ConflictList issues={dashboard.conflictReport.issues} state={state} onLocate={onLocate} />
          ) : (
            <p className="dashboard-home__conflict-empty">目前沒有偵測到座位衝突。</p>
          )}
        </section>

        <section className="dashboard-home__panel dashboard-home__panel--tasks" aria-label="待辦檢查">
          <div>
            <h2 className="dashboard-home__section-title">待處理項目</h2>
          </div>
          {primaryTasks.length > 0 ? (
            <ul className="dashboard-home__task-list">
              {primaryTasks.map(task => <DashboardTask key={task.label} task={task} />)}
            </ul>
          ) : (
            <p className="dashboard-home__task-empty">目前沒有待處理項目。</p>
          )}
          {isMobile && completedTasks.length > 0 ? (
            <>
              <button
                className="dashboard-home__completed-toggle"
                type="button"
                aria-expanded={completedTasksOpen}
                aria-controls="dashboard-completed-tasks"
                onClick={() => setCompletedTasksOpen(open => !open)}
              >
                <span>已完成 {completedTasks.length} 項</span>
                <span aria-hidden="true">{completedTasksOpen ? '收合' : '展開'}</span>
              </button>
              <ul
                id="dashboard-completed-tasks"
                className="dashboard-home__task-list dashboard-home__task-list--completed"
                hidden={!completedTasksOpen}
              >
                {completedTasks.map(task => <DashboardTask key={task.label} task={task} />)}
              </ul>
            </>
          ) : null}
        </section>

        <section
          id="dashboard-local-data"
          className="dashboard-home__panel dashboard-home__panel--status"
          aria-label="系統摘要"
          hidden={isMobile && !secondaryToolsOpen}
        >
          <div>
            <h2 className="dashboard-home__section-title">本機資料</h2>
          </div>
          <dl className="dashboard-home__status-list">
            <div>
              <dt>目前活動</dt>
              <dd>{currentEvent?.name ?? '未命名活動'}</dd>
            </div>
            <div>
              <dt>儲存位置</dt>
              <dd>此瀏覽器 IndexedDB</dd>
            </div>
            <div>
              <dt>最後儲存</dt>
              <dd>{formatSaved(lastSaved)}</dd>
            </div>
            <div>
              <dt>上次備份</dt>
              <dd>{backupTimeLabel}</dd>
            </div>
            <div>
              <dt>桌次容量</dt>
              <dd>{stats.assignedSeats} / {dashboard.tableCapacity}</dd>
            </div>
          </dl>
        </section>
      </div>

      <button
        className="dashboard-home__secondary-toggle"
        type="button"
        hidden={!isMobile}
        aria-expanded={secondaryToolsOpen}
        aria-controls="dashboard-data-safety dashboard-templates dashboard-local-data"
        onClick={() => setSecondaryToolsOpen(open => !open)}
      >
        <span>更多工具與資料</span>
        <span aria-hidden="true">{secondaryToolsOpen ? '收合' : '展開'}</span>
      </button>
    </main>
  );
}

function DashboardTask({ task }) {
  return (
    <li className={`dashboard-home__task dashboard-home__task--${task.state}`}>
      <span className={`dashboard-home__task-state dashboard-home__task-state--${task.state}`} aria-label={`狀態：${formatTaskState(task.state)}`}>
        {formatTaskState(task.state)}
      </span>
      <div>
        <strong>{task.label}</strong>
        <span>{task.detail}</span>
      </div>
    </li>
  );
}

function formatEventSummary(event) {
  if (!event) return '活動資訊未設定';
  const details = [event.eventDate || '日期未設定', event.venueName || '場地未設定'];
  return details.join(' · ');
}
function getPrimaryAction({ stats, importLoading, onImport, onGoToSeats, onExportFloorPDF }) {
  if (stats.partyTotal === 0) {
    return {
      label: importLoading ? '匯入中' : '匯入賓客',
      onClick: onImport,
      disabled: importLoading,
    };
  }

  if (stats.unassignedSeats > 0) {
    return {
      label: `處理 ${stats.unassignedSeats} 位未分配`,
      onClick: onGoToSeats,
      disabled: false,
    };
  }

  return {
    label: '檢查並匯出桌次圖',
    onClick: onExportFloorPDF,
    disabled: false,
  };
}

function buildDashboardState(state, stats, lastSaved, lastBackupExportedAt, largeImport, backupChangeCount, currentEvent) {
  const tableCapacity = (state.tables ?? []).reduce((sum, table) => sum + (table.seats ?? 10), 0);
  const fullTableCount = (state.tables ?? []).filter(table =>
    (table.guestIds ?? []).filter(Boolean).length >= (table.seats ?? 10)
  ).length;
  const incompletePartyCount = countIncompleteParties(state);
  const categoryReviewCount = (state.guests ?? []).filter(guest => !guest.category || guest.category === '其他').length;
  const conflictReport = analyzeSeatingConflicts(state);
  const backupReminder = buildBackupReminder({
    state,
    activity: currentEvent,
    lastBackupExportedAt,
    importSummary: largeImport,
    changeCountSinceBackup: backupChangeCount,
  });

  const tasks = [
    {
      label: '名單匯入',
      detail: stats.partyTotal > 0 ? `${stats.partyTotal} 筆來源已在工作台` : '尚未匯入來源名單',
      state: stats.partyTotal > 0 ? 'done' : 'warning',
    },
    {
      label: '未分配座位',
      detail: stats.unassignedSeats > 0 ? `${stats.unassignedSeats} 位等待安排` : '所有座位需求已安排',
      state: stats.unassignedSeats > 0 ? 'warning' : 'done',
    },
    {
      label: '滿桌狀態',
      detail: fullTableCount > 0 ? `${fullTableCount} 桌已滿` : '目前沒有滿桌',
      state: fullTableCount > 0 ? 'notice' : 'done',
    },
    {
      label: '同行完整性',
      detail: incompletePartyCount > 0 ? `${incompletePartyCount} 組同行需確認` : '未偵測到拆桌或半安置同行',
      state: incompletePartyCount > 0 ? 'warning' : 'done',
    },
    {
      label: '分類確認',
      detail: categoryReviewCount > 0 ? `${categoryReviewCount} 位使用其他或空分類` : '分類已完成',
      state: categoryReviewCount > 0 ? 'notice' : 'done',
    },
    {
      label: '本機儲存',
      detail: lastSaved ? '排座資料已保存於此瀏覽器' : '等待首次變更後自動儲存',
      state: lastSaved ? 'done' : 'notice',
    },
    {
      label: '備份提醒',
      detail: backupReminder.message,
      state: backupReminder.shouldRemind ? backupReminder.severity : 'done',
    },
  ];

  return {
    tableCapacity,
    metrics: [
      { label: '來源筆數', value: stats.partyTotal, note: 'Google Sheets 來源列' },
      { label: '實際人數', value: stats.seatTotal, note: '需要安排的座位' },
      { label: '已分配座位', value: stats.assignedSeats, note: `${stats.seatTotal > 0 ? Math.round((stats.assignedSeats / stats.seatTotal) * 100) : 0}% 完成` },
      { label: '未分配座位', value: stats.unassignedSeats, note: stats.unassignedSeats > 0 ? '需進座位圖處理' : '無待安排座位' },
      { label: '桌次數', value: state.tables.length, note: `總容量 ${tableCapacity} 位` },
      { label: '滿桌數', value: fullTableCount, note: fullTableCount > 0 ? '容量已滿' : '仍有餘裕' },
    ],
    tasks,
    conflictReport,
    backupReminder,
  };
}

function countIncompleteParties(state) {
  const guestsById = new Map((state.guests ?? []).map(guest => [guest.id, guest]));

  return (state.partyRows ?? []).filter(row => {
    const tableIds = (row.guestIds ?? []).map(id => guestsById.get(id)?.tableId ?? null);
    const assignedCount = tableIds.filter(Boolean).length;
    const assignedTables = new Set(tableIds.filter(Boolean));
    return (assignedCount > 0 && assignedCount < tableIds.length) || assignedTables.size > 1;
  }).length;
}

function formatTaskState(state) {
  switch (state) {
    case 'done':
      return '完成';
    case 'warning':
      return '處理';
    case 'notice':
      return '留意';
    default:
      return '檢查';
  }
}

function formatConflictSummary(summary) {
  if (!summary?.total) return '無衝突';
  const blocking = (summary.error ?? 0) + (summary.warning ?? 0);
  if (blocking > 0) return `${blocking} 項需處理`;
  return `${summary.notice ?? 0} 項提醒`;
}
function formatSaved(iso) {
  if (!iso) return '尚未儲存';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '時間未知';
  return d.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
