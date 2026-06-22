import { useMemo, useState } from 'react';
import './EventManager.css';

export default function EventManager({
  events = [],
  currentEvent,
  onCreateEvent,
  onSwitchEvent,
  onDuplicateEvent,
  onDeleteEvent,
}) {
  const [draftName, setDraftName] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftVenue, setDraftVenue] = useState('');
  const [busyAction, setBusyAction] = useState(null);
  const canUseActions = !busyAction;
  const eventOptions = useMemo(() => events, [events]);
  const currentMeta = formatEventMeta(currentEvent);

  const handleCreate = async (event) => {
    event.preventDefault();
    if (!onCreateEvent || !canUseActions) return;

    const name = draftName.trim() || `新活動 ${events.length + 1}`;
    setBusyAction('create');
    try {
      await onCreateEvent({
        name,
        eventDate: draftDate,
        venueName: draftVenue.trim(),
      });
      setDraftName('');
      setDraftDate('');
      setDraftVenue('');
    } catch (error) {
      console.error('[EventManager] Create event failed:', error);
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

      <form className="event-manager__create" onSubmit={handleCreate}>
        <input
          type="text"
          value={draftName}
          onChange={event => setDraftName(event.target.value)}
          placeholder="活動名稱"
          aria-label="活動名稱"
          disabled={!canUseActions}
        />
        <input
          type="date"
          value={draftDate}
          onChange={event => setDraftDate(event.target.value)}
          aria-label="活動日期"
          disabled={!canUseActions}
        />
        <input
          type="text"
          value={draftVenue}
          onChange={event => setDraftVenue(event.target.value)}
          placeholder="場地"
          aria-label="活動場地"
          disabled={!canUseActions}
        />
        <button className="btn btn-primary" type="submit" disabled={!canUseActions || !onCreateEvent}>
          {busyAction === 'create' ? '建立中' : '建立活動'}
        </button>
      </form>

      <div className="event-manager__actions" aria-label="目前活動操作">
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
    </section>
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