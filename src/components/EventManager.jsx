import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { DEFAULT_TABLE_CAPACITY, DEFAULT_TABLE_COUNT, TABLE_TYPES } from '../utils/constants';
import { claimOnboardingIntent, createOnboardingResult } from '../utils/onboardingCoordinator';
import './EventManager.css';

const EventManager = forwardRef(function EventManager({
  events = [],
  currentEvent,
  onCreateEvent,
  onUpdateEvent,
  onSwitchEvent,
  onDuplicateEvent,
  onDeleteEvent,
  onOnboardingResult,
}, ref) {
  const [draftName, setDraftName] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftVenue, setDraftVenue] = useState('');
  const [draftEventType, setDraftEventType] = useState('wedding');
  const [draftEstimatedGuestCount, setDraftEstimatedGuestCount] = useState('');
  const [draftTableCount, setDraftTableCount] = useState(String(DEFAULT_TABLE_COUNT));
  const [draftDefaultTableCapacity, setDraftDefaultTableCapacity] = useState(String(DEFAULT_TABLE_CAPACITY));
  const [draftDefaultTableType, setDraftDefaultTableType] = useState('round');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const handledOnboardingCommandsRef = useRef(new Set());
  const canUseActions = !busyAction;
  const eventOptions = useMemo(() => events, [events]);
  const currentMeta = formatEventMeta(currentEvent);
  const nextEventName = `新活動 ${events.length + 1}`;
  const dialogMode = createDialogOpen ? 'create' : editDialogOpen ? 'edit' : null;

  const handleToggleExpanded = () => {
    setIsExpanded(value => !value);
  };

  const handleOpenCreateDialog = () => {
    if (!canUseActions || !onCreateEvent) return;
    setDraftName('');
    setDraftDate('');
    setDraftVenue('');
    setDraftEventType('wedding');
    setDraftEstimatedGuestCount('');
    setDraftTableCount(String(DEFAULT_TABLE_COUNT));
    setDraftDefaultTableCapacity(String(DEFAULT_TABLE_CAPACITY));
    setDraftDefaultTableType('round');
    setCreateDialogOpen(true);
    setEditDialogOpen(false);
  };

  const handleOpenEditDialog = () => {
    if (!canUseActions || !currentEvent || !onUpdateEvent) return;
    setDraftName(currentEvent.name ?? '');
    setDraftDate(currentEvent.eventDate ?? '');
    setDraftVenue(currentEvent.venueName ?? '');
    setDraftEventType(currentEvent.eventType ?? 'wedding');
    setDraftEstimatedGuestCount(currentEvent.estimatedGuestCount != null ? String(currentEvent.estimatedGuestCount) : '');
    setDraftTableCount(String(currentEvent.tableCount ?? DEFAULT_TABLE_COUNT));
    setDraftDefaultTableCapacity(String(currentEvent.defaultTableCapacity ?? currentEvent.defaultTableSize ?? DEFAULT_TABLE_CAPACITY));
    setDraftDefaultTableType(currentEvent.defaultTableType ?? 'round');
    setEditDialogOpen(true);
    setCreateDialogOpen(false);
  };

  const handleCloseDetailsDialog = () => {
    if (busyAction === 'create' || busyAction === 'update') return;
    setCreateDialogOpen(false);
    setEditDialogOpen(false);
  };

  const handleCreate = async ({ name: inputName, eventDate, venueName, eventType, estimatedGuestCount, tableCount, defaultTableCapacity, defaultTableType }) => {
    if (!onCreateEvent || !canUseActions) {
      return { status: 'error', error: new Error('目前無法建立活動') };
    }

    const name = inputName.trim() || nextEventName;
    setBusyAction('create');
    try {
      const result = await onCreateEvent({
        name,
        eventDate,
        venueName: venueName.trim(),
        eventType,
        estimatedGuestCount: parseOptionalInteger(estimatedGuestCount),
        tableCount: parsePositiveInteger(tableCount, DEFAULT_TABLE_COUNT),
        defaultTableCapacity: parsePositiveInteger(defaultTableCapacity, DEFAULT_TABLE_CAPACITY),
        defaultTableType,
      });
      setDraftName('');
      setDraftDate('');
      setDraftVenue('');
      setDraftEventType('wedding');
      setDraftEstimatedGuestCount('');
      setDraftTableCount(String(DEFAULT_TABLE_COUNT));
      setDraftDefaultTableCapacity(String(DEFAULT_TABLE_CAPACITY));
      setDraftDefaultTableType('round');
      setCreateDialogOpen(false);
      return { status: 'success', event: result?.event ?? null };
    } catch (error) {
      console.error('[EventManager] Create event failed:', error);
      return { status: 'error', error };
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdate = async ({ name: inputName, eventDate, venueName, eventType, estimatedGuestCount }) => {
    if (!currentEvent || !onUpdateEvent || !canUseActions) return;

    const name = inputName.trim() || currentEvent.name || '未命名活動';
    setBusyAction('update');
    try {
      await onUpdateEvent(currentEvent.id, {
        name,
        eventDate,
        venueName: venueName.trim(),
        eventType,
        estimatedGuestCount: parseOptionalInteger(estimatedGuestCount),
      });
      setEditDialogOpen(false);
    } catch (error) {
      console.error('[EventManager] Update event failed:', error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitch = async (event) => {
    const nextEventId = event.target.value;
    if (!nextEventId || nextEventId === currentEvent?.id || !onSwitchEvent || !canUseActions) return;

    setBusyAction(`switch:${nextEventId}`);
    try {
      await onSwitchEvent(nextEventId);
    } catch (error) {
      console.error('[EventManager] Switch event failed:', error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicate = async () => {
    if (!currentEvent || !onDuplicateEvent || !canUseActions) return;

    setBusyAction('duplicate');
    try {
      await onDuplicateEvent(currentEvent.id, {
        name: `${currentEvent.name} 複本`,
      });
    } catch (error) {
      console.error('[EventManager] Duplicate event failed:', error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    if (!currentEvent || !onDeleteEvent || !canUseActions) return;

    setBusyAction('delete');
    try {
      await onDeleteEvent(currentEvent.id);
    } catch (error) {
      console.error('[EventManager] Delete event failed:', error);
    } finally {
      setBusyAction(null);
    }
  };

  const reportOnboardingResult = (intent, status, error) => {
    const result = createOnboardingResult(intent, status, {
      ...(error ? { error: error.message ?? String(error) } : {}),
    });
    onOnboardingResult?.(result);
    return result;
  };

  useImperativeHandle(ref, () => ({
    handleOnboardingIntent(intent) {
      if (!claimOnboardingIntent(intent, handledOnboardingCommandsRef.current)) return null;

      if (intent.kind === 'cancel') {
        setCreateDialogOpen(false);
        setEditDialogOpen(false);
        setIsExpanded(false);
        return reportOnboardingResult(intent, 'cancelled');
      }

      if (intent.kind === 'reverse') {
        if (intent.stepId === 'activity-management-dialog') {
          setCreateDialogOpen(false);
          setEditDialogOpen(false);
          setIsExpanded(true);
        } else if (intent.stepId === 'activity-management-create') {
          setCreateDialogOpen(false);
          setEditDialogOpen(false);
          setIsExpanded(false);
        }
        return reportOnboardingResult(intent, 'success');
      }

      if (intent.stepId === 'activity-management') {
        setCreateDialogOpen(false);
        setEditDialogOpen(false);
        setIsExpanded(intent.kind === 'execute');
        return reportOnboardingResult(intent, intent.kind === 'execute' ? 'success' : 'ready');
      }

      if (intent.stepId === 'activity-management-create') {
        setCreateDialogOpen(false);
        setEditDialogOpen(false);
        setIsExpanded(true);
        if (intent.kind === 'execute') {
          if (!onCreateEvent || busyAction) {
            return reportOnboardingResult(intent, 'error', new Error('目前無法開啟建立活動表單'));
          }
          handleOpenCreateDialog();
          return reportOnboardingResult(intent, 'success');
        }
        return reportOnboardingResult(intent, 'ready');
      }

      if (intent.stepId === 'activity-management-dialog') {
        setIsExpanded(true);
        if (intent.kind === 'prepare') {
          if (!createDialogOpen) handleOpenCreateDialog();
          return reportOnboardingResult(intent, 'ready');
        }
        if (intent.kind === 'execute') {
          if (!createDialogOpen) {
            return reportOnboardingResult(intent, 'error', new Error('活動表單已關閉，請重新開啟後再試'));
          }
          const createPromise = handleCreate({
            name: draftName,
            eventDate: draftDate,
            venueName: draftVenue,
            eventType: draftEventType,
            estimatedGuestCount: draftEstimatedGuestCount,
            tableCount: draftTableCount,
            defaultTableCapacity: draftDefaultTableCapacity,
            defaultTableType: draftDefaultTableType,
          });
          void Promise.resolve(createPromise).then(outcome => {
            if (outcome?.status === 'success') {
              reportOnboardingResult(intent, 'success');
            } else {
              reportOnboardingResult(
                intent,
                'error',
                outcome?.error ?? new Error('建立活動失敗，請檢查資料後重試')
              );
            }
          });
          return null;
        }
      }

      return reportOnboardingResult(intent, 'error', new Error('不支援的引導操作'));
    },
  }));

  return (
    <section className={['event-manager', isExpanded ? 'event-manager--expanded' : 'event-manager--collapsed'].join(' ')} aria-label="活動管理" data-tour="activity-management">
      {!isExpanded ? (
        <button
          className="event-manager__compact"
          type="button"
          onClick={handleToggleExpanded}
          aria-expanded="false"
          aria-controls="event-manager-panel"
          data-tour="activity-management-expand"
        >
          <span className="event-manager__compact-title">活動管理</span>
          <span className="event-manager__compact-current">
            <strong>{currentEvent?.name ?? '尚未建立活動'}</strong>
            <span>{currentMeta}</span>
          </span>
          <span className="event-manager__compact-action" aria-hidden="true">展開</span>
        </button>
      ) : (
        <div id="event-manager-panel" className="event-manager__panel">
          <div className="event-manager__current">
            <span className="event-manager__label">目前活動</span>
            <strong>{currentEvent?.name ?? '尚未建立活動'}</strong>
            <span>{currentMeta}</span>
          </div>

          <div className="event-manager__switcher">
            <label htmlFor="event-manager-select">切換活動</label>
            <select
              id="event-manager-select"
              value={currentEvent?.id ?? ''}
              onChange={handleSwitch}
              disabled={!canUseActions || eventOptions.length === 0}
            >
              {eventOptions.length === 0 ? (
                <option value="">尚無活動</option>
              ) : null}
              {eventOptions.map(option => (
                <option key={option.id} value={option.id}>
                  {option.name} · {formatEventDate(option.eventDate)}
                </option>
              ))}
            </select>
          </div>

          <div className="event-manager__create-action">
            <span>新增活動資料</span>
            <button
              className="btn btn-primary"
              type="button"
              onClick={handleOpenCreateDialog}
              disabled={!canUseActions || !onCreateEvent}
              data-tour="activity-management-create"
            >
              {busyAction === 'create' ? '建立中' : '建立活動'}
            </button>
          </div>

          <div className="event-manager__actions" aria-label="目前活動操作">
            <button
              className="btn btn-secondary"
              type="button"
              onClick={handleOpenEditDialog}
              disabled={!canUseActions || !currentEvent || !onUpdateEvent}
            >
              {busyAction === 'update' ? '更新中' : '編輯活動'}
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={handleDuplicate}
              disabled={!canUseActions || !currentEvent || !onDuplicateEvent}
            >
              {busyAction === 'duplicate' ? '複製中' : '複製目前活動'}
            </button>
            <button
              className="btn btn-ghost event-manager__danger"
              type="button"
              onClick={handleDelete}
              disabled={!canUseActions || !currentEvent || !onDeleteEvent}
            >
              {busyAction === 'delete' ? '刪除中' : '刪除目前活動'}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={handleToggleExpanded}
              data-tour="activity-management-collapse"
            >
              收合
            </button>
          </div>
        </div>
      )}
      {dialogMode ? (
        <ActivityDetailsDialog
          mode={dialogMode}
          busy={busyAction === 'create' || busyAction === 'update'}
          defaultName={nextEventName}
          name={draftName}
          eventDate={draftDate}
          venueName={draftVenue}
          eventType={draftEventType}
          estimatedGuestCount={draftEstimatedGuestCount}
          tableCount={draftTableCount}
          defaultTableCapacity={draftDefaultTableCapacity}
          defaultTableType={draftDefaultTableType}
          onNameChange={setDraftName}
          onEventDateChange={setDraftDate}
          onVenueNameChange={setDraftVenue}
          onEventTypeChange={setDraftEventType}
          onEstimatedGuestCountChange={setDraftEstimatedGuestCount}
          onTableCountChange={setDraftTableCount}
          onDefaultTableCapacityChange={setDraftDefaultTableCapacity}
          onDefaultTableTypeChange={setDraftDefaultTableType}
          onCancel={handleCloseDetailsDialog}
          onSubmit={dialogMode === 'edit' ? handleUpdate : handleCreate}
        />
      ) : null}
    </section>
  );
});

export default EventManager;

function ActivityDetailsDialog({
  mode,
  busy = false,
  defaultName,
  name,
  eventDate,
  venueName,
  eventType,
  estimatedGuestCount,
  tableCount,
  defaultTableCapacity,
  defaultTableType,
  onNameChange,
  onEventDateChange,
  onVenueNameChange,
  onEventTypeChange,
  onEstimatedGuestCountChange,
  onTableCountChange,
  onDefaultTableCapacityChange,
  onDefaultTableTypeChange,
  onCancel,
  onSubmit,
}) {
  const titleId = 'event-details-title';
  const descId = 'event-details-desc';
  const panelRef = useRef(null);
  const nameInputRef = useRef(null);
  const isEditMode = mode === 'edit';
  const kicker = isEditMode ? '更新活動基本資料' : '填寫活動基本資料';
  const title = isEditMode ? '編輯活動' : '建立活動';
  const description = isEditMode
    ? '這只會更新目前活動的名稱、日期與場地，不會改動賓客、桌次或座位安排。'
    : '活動建立後會儲存在此裝置的瀏覽器，可再匯入賓客與安排桌次。';
  const submitLabel = isEditMode ? '儲存活動' : '建立活動';
  const busyLabel = isEditMode ? '更新中' : '建立中';

  useEffect(() => {
    const previousActiveElement = document.activeElement;
    nameInputRef.current?.focus();
    return () => {
      if (previousActiveElement instanceof HTMLElement) {
        previousActiveElement.focus();
      }
    };
  }, []);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!busy) onCancel();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = panelRef.current?.querySelectorAll(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    );
    if (!focusable?.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (busy) return;

    const formData = new FormData(event.currentTarget);
    const payload = {
      name: String(formData.get('name') ?? name),
      eventDate: String(formData.get('eventDate') ?? eventDate),
      venueName: String(formData.get('venueName') ?? venueName),
      eventType: String(formData.get('eventType') ?? eventType),
      estimatedGuestCount: String(formData.get('estimatedGuestCount') ?? estimatedGuestCount),
    };

    if (!isEditMode) {
      payload.tableCount = String(formData.get('tableCount') ?? tableCount);
      payload.defaultTableCapacity = String(formData.get('defaultTableCapacity') ?? defaultTableCapacity);
      payload.defaultTableType = String(formData.get('defaultTableType') ?? defaultTableType);
    }

    onSubmit(payload);
  };

  return (
    <div className="event-manager__dialog" role="presentation" data-mobile-modal="true" onKeyDown={handleKeyDown}>
      <div
        ref={panelRef}
        className="event-manager__dialog-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <header className="event-manager__dialog-header">
          <div>
            <p className="event-manager__dialog-kicker">{kicker}</p>
            <h2 id={titleId}>{title}</h2>
            <p id={descId}>{description}</p>
          </div>
          <button
            className="btn btn-ghost"
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label={isEditMode ? '關閉編輯活動視窗' : '關閉建立活動視窗'}
            data-tour="activity-management-dialog-close"
          >
            關閉
          </button>
        </header>

        <form
          className="event-manager__dialog-form"
          onSubmit={handleSubmit}
          data-tour-action="activity-management-dialog-submit"
        >
          <label
            className="event-manager__field"
            htmlFor="event-details-name"
            data-tour="activity-management-dialog-name"
          >
            <span>活動名稱</span>
            <input
              ref={nameInputRef}
              id="event-details-name"
              name="name"
              type="text"
              value={name}
              onChange={event => onNameChange(event.target.value)}
              placeholder={isEditMode ? '未命名活動' : defaultName}
              autoComplete="off"
              disabled={busy}
            />
          </label>

          <label className="event-manager__field" htmlFor="event-details-date">
            <span>日期</span>
            <input
              id="event-details-date"
              name="eventDate"
              type="date"
              value={eventDate}
              onChange={event => onEventDateChange(event.target.value)}
              disabled={busy}
            />
          </label>

          <label className="event-manager__field" htmlFor="event-details-venue">
            <span>場地</span>
            <input
              id="event-details-venue"
              name="venueName"
              type="text"
              value={venueName}
              onChange={event => onVenueNameChange(event.target.value)}
              placeholder="例如：晶宴日光香頌"
              autoComplete="off"
              disabled={busy}
            />
          </label>

          <div className="event-manager__dialog-grid">
            <label className="event-manager__field" htmlFor="event-details-type">
              <span>活動類型</span>
              <select id="event-details-type" name="eventType" value={eventType} onChange={event => onEventTypeChange(event.target.value)} disabled={busy}>
                <option value="wedding">婚禮</option>
                <option value="company-banquet">公司尾牙</option>
                <option value="family-dinner">家族聚餐</option>
                <option value="restaurant-event">餐廳包場</option>
                <option value="other">其他活動</option>
              </select>
            </label>
            <label className="event-manager__field" htmlFor="event-details-estimated-guests">
              <span>預估人數</span>
              <input id="event-details-estimated-guests" name="estimatedGuestCount" type="number" min="0" inputMode="numeric" value={estimatedGuestCount} onChange={event => onEstimatedGuestCountChange(event.target.value)} disabled={busy} />
            </label>
            {!isEditMode ? (
              <>
                <label className="event-manager__field" htmlFor="event-details-table-count">
                  <span>桌數</span>
                  <input id="event-details-table-count" name="tableCount" type="number" min="1" max="80" inputMode="numeric" value={tableCount} onChange={event => onTableCountChange(event.target.value)} disabled={busy} />
                </label>
                <label className="event-manager__field" htmlFor="event-details-capacity">
                  <span>每桌預設人數</span>
                  <input id="event-details-capacity" name="defaultTableCapacity" type="number" min="2" max="16" inputMode="numeric" value={defaultTableCapacity} onChange={event => onDefaultTableCapacityChange(event.target.value)} disabled={busy} />
                </label>
                <label className="event-manager__field" htmlFor="event-details-table-type">
                  <span>桌型預設值</span>
                  <select id="event-details-table-type" name="defaultTableType" value={defaultTableType} onChange={event => onDefaultTableTypeChange(event.target.value)} disabled={busy}>
                    {TABLE_TYPES.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
                  </select>
                </label>
              </>
            ) : null}
          </div>

          <p className="event-manager__dialog-note">
            {isEditMode
              ? '儲存後會立即更新活動列、總覽摘要與完整備份中的活動資訊。'
              : `若未填活動名稱，系統會使用「${defaultName}」。`}
          </p>

          <footer className="event-manager__dialog-footer">
            <button className="btn btn-secondary" type="button" onClick={onCancel} disabled={busy}>
              取消
            </button>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={busy}
              data-tour="activity-management-dialog-submit"
            >
              {busy ? busyLabel : submitLabel}
            </button>
          </footer>
        </form>
        <div data-onboarding-coach-host />
      </div>
    </div>
  );
}

function formatEventMeta(event) {
  if (!event) return '本機活動資料會儲存在此瀏覽器';
  const details = [formatEventDate(event.eventDate), event.venueName || '場地未設定'];
  return details.join(' · ');
}

function formatEventDate(value) {
  if (!value) return '日期未設定';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function parseOptionalInteger(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.floor(parsed);
}

function parsePositiveInteger(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.floor(parsed);
}
