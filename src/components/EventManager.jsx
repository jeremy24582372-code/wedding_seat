import { useEffect, useMemo, useRef, useState } from 'react';
import './EventManager.css';

export default function EventManager({
  events = [],
  currentEvent,
  onCreateEvent,
  onUpdateEvent,
  onSwitchEvent,
  onDuplicateEvent,
  onDeleteEvent,
}) {
  const [draftName, setDraftName] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftVenue, setDraftVenue] = useState('');
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const canUseActions = !busyAction;
  const eventOptions = useMemo(() => events, [events]);
  const currentMeta = formatEventMeta(currentEvent);
  const nextEventName = `新活動 ${events.length + 1}`;
  const dialogMode = createDialogOpen ? 'create' : editDialogOpen ? 'edit' : null;

  const handleOpenCreateDialog = () => {
    if (!canUseActions || !onCreateEvent) return;
    setDraftName('');
    setDraftDate('');
    setDraftVenue('');
    setCreateDialogOpen(true);
    setEditDialogOpen(false);
  };

  const handleOpenEditDialog = () => {
    if (!canUseActions || !currentEvent || !onUpdateEvent) return;
    setDraftName(currentEvent.name ?? '');
    setDraftDate(currentEvent.eventDate ?? '');
    setDraftVenue(currentEvent.venueName ?? '');
    setEditDialogOpen(true);
    setCreateDialogOpen(false);
  };

  const handleCloseDetailsDialog = () => {
    if (busyAction === 'create' || busyAction === 'update') return;
    setCreateDialogOpen(false);
    setEditDialogOpen(false);
  };

  const handleCreate = async ({ name: inputName, eventDate, venueName }) => {
    if (!onCreateEvent || !canUseActions) return;

    const name = inputName.trim() || nextEventName;
    setBusyAction('create');
    try {
      await onCreateEvent({
        name,
        eventDate,
        venueName: venueName.trim(),
      });
      setDraftName('');
      setDraftDate('');
      setDraftVenue('');
      setCreateDialogOpen(false);
    } catch (error) {
      console.error('[EventManager] Create event failed:', error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdate = async ({ name: inputName, eventDate, venueName }) => {
    if (!currentEvent || !onUpdateEvent || !canUseActions) return;

    const name = inputName.trim() || currentEvent.name || '未命名活動';
    setBusyAction('update');
    try {
      await onUpdateEvent(currentEvent.id, {
        name,
        eventDate,
        venueName: venueName.trim(),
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

  return (
    <section className="event-manager" aria-label="活動管理">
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
      </div>

      {dialogMode ? (
        <ActivityDetailsDialog
          mode={dialogMode}
          busy={busyAction === 'create' || busyAction === 'update'}
          defaultName={nextEventName}
          name={draftName}
          eventDate={draftDate}
          venueName={draftVenue}
          onNameChange={setDraftName}
          onEventDateChange={setDraftDate}
          onVenueNameChange={setDraftVenue}
          onCancel={handleCloseDetailsDialog}
          onSubmit={dialogMode === 'edit' ? handleUpdate : handleCreate}
        />
      ) : null}
    </section>
  );
}

function ActivityDetailsDialog({
  mode,
  busy = false,
  defaultName,
  name,
  eventDate,
  venueName,
  onNameChange,
  onEventDateChange,
  onVenueNameChange,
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
    : '活動建立後會儲存在目前這台桌面瀏覽器，可再匯入賓客與安排桌次。';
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
    onSubmit({
      name: String(formData.get('name') ?? name),
      eventDate: String(formData.get('eventDate') ?? eventDate),
      venueName: String(formData.get('venueName') ?? venueName),
    });
  };

  return (
    <div className="event-manager__dialog" role="presentation" onKeyDown={handleKeyDown}>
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
          >
            關閉
          </button>
        </header>

        <form className="event-manager__dialog-form" onSubmit={handleSubmit}>
          <label className="event-manager__field" htmlFor="event-details-name">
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

          <p className="event-manager__dialog-note">
            {isEditMode
              ? '儲存後會立即更新活動列、總覽摘要與完整備份中的活動資訊。'
              : `若未填活動名稱，系統會使用「${defaultName}」。`}
          </p>

          <footer className="event-manager__dialog-footer">
            <button className="btn btn-secondary" type="button" onClick={onCancel} disabled={busy}>
              取消
            </button>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? busyLabel : submitLabel}
            </button>
          </footer>
        </form>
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