import { useDeferredValue, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import { GROUP_PREFERENCES } from '../utils/guestGroups';

function GroupCreateFormFields({
  name,
  preference,
  notes,
  search,
  selectedIds,
  visibleGuests,
  tableById,
  onNameChange,
  onPreferenceChange,
  onNotesChange,
  onSearchChange,
  onToggleGuest,
}) {
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const hasSearch = search.trim().length > 0;

  return (
    <>
      <div className="group-manager__create-grid">
        <label>
          <span>群組名稱</span>
          <input
            value={name}
            onChange={event => onNameChange(event.target.value)}
            placeholder="例如主桌家人、同事 A 桌"
          />
        </label>
        <label>
          <span>偏好</span>
          <select value={preference} onChange={event => onPreferenceChange(event.target.value)}>
            {GROUP_PREFERENCES.map(item => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>備註</span>
          <input value={notes} onChange={event => onNotesChange(event.target.value)} placeholder="選填" />
        </label>
      </div>

      <div className="group-manager__guest-picker">
        <label className="group-manager__guest-search">
          <span>搜尋可加入群組的賓客</span>
          <input
            type="search"
            value={search}
            onChange={event => onSearchChange(event.target.value)}
            placeholder="搜尋姓名、分類、桌次或飲食"
          />
        </label>
        <div className="group-manager__guest-list" aria-live="polite">
          {visibleGuests.length > 0 ? visibleGuests.map(guest => (
            <label className="group-manager__guest-option" key={guest.id}>
              <input
                type="checkbox"
                checked={selectedIdSet.has(guest.id)}
                onChange={() => onToggleGuest(guest.id)}
              />
              <span>
                <strong>{guest.name}</strong>
                <small>
                  {guest.category} · {guest.tableId ? tableById.get(guest.tableId)?.label ?? '未知桌次' : '未分配'}
                </small>
              </span>
            </label>
          )) : (
            <p className="group-manager__guest-empty">
              {hasSearch ? '沒有符合搜尋的賓客。' : '目前沒有可加入群組的賓客。'}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function MobileGroupCreateDialog({
  formId,
  selectedCount,
  fields,
  onClose,
  onSubmit,
}) {
  const backdropRef = useRef(null);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const titleId = `${formId}-title`;
  const descriptionId = `${formId}-description`;

  useDialogFocusScope({
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onClose,
  });

  const handleBackdropClick = (event) => {
    if (event.target === backdropRef.current) onClose();
  };

  return (
    <div
      ref={backdropRef}
      className="group-create-dialog"
      role="presentation"
      data-mobile-modal="true"
      data-group-create-panel="mobile"
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        className="group-create-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
      >
        <form id={formId} className="group-create-dialog__form" onSubmit={onSubmit}>
          <header className="group-create-dialog__header">
            <div>
              <h2 id={titleId}>建立群組</h2>
              <p id={descriptionId}>選取同行賓客，再設定群組名稱與排座偏好。</p>
            </div>
            <button ref={closeButtonRef} type="button" onClick={onClose}>
              關閉
            </button>
          </header>

          <div className="group-create-dialog__body">
            <GroupCreateFormFields {...fields} />
          </div>

          <footer className="group-create-dialog__footer">
            <span aria-live="polite">已選 {selectedCount} 位</span>
            <div>
              <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
              <button type="submit" className="btn btn-primary" disabled={selectedCount === 0}>
                建立選取群組
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}

export default function GroupCreatePanel({
  open,
  isMobile,
  guests,
  tableById,
  onCreateGroup,
  onClose,
}) {
  const reactId = useId();
  const formId = `group-create-form-${reactId.replaceAll(':', '')}`;
  const [name, setName] = useState('');
  const [preference, setPreference] = useState('same-table');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const deferredSearch = useDeferredValue(search);

  const visibleGuests = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return guests.filter(guest => {
      if (!query) return true;
      const tableLabel = guest.tableId ? tableById.get(guest.tableId)?.label ?? '' : '未分配';
      return `${guest.name} ${guest.category} ${guest.diet ?? ''} ${tableLabel}`.toLowerCase().includes(query);
    });
  }, [deferredSearch, guests, tableById]);

  const toggleSelected = (guestId) => {
    setSelectedIds(current => (
      current.includes(guestId)
        ? current.filter(id => id !== guestId)
        : [...current, guestId]
    ));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (selectedIds.length === 0) return;

    onCreateGroup({
      name,
      guestIds: selectedIds,
      preference,
      notes,
    });
    setName('');
    setPreference('same-table');
    setNotes('');
    setSearch('');
    setSelectedIds([]);
    onClose();
  };

  if (!open) return null;

  const fields = {
    name,
    preference,
    notes,
    search,
    selectedIds,
    visibleGuests,
    tableById,
    onNameChange: setName,
    onPreferenceChange: setPreference,
    onNotesChange: setNotes,
    onSearchChange: setSearch,
    onToggleGuest: toggleSelected,
  };

  if (isMobile) {
    return createPortal(
      <MobileGroupCreateDialog
        formId={formId}
        selectedCount={selectedIds.length}
        fields={fields}
        onClose={onClose}
        onSubmit={handleSubmit}
      />,
      document.body
    );
  }

  return (
    <section className="group-manager__create" aria-label="建立群組" data-group-create-panel="desktop">
      <div className="group-manager__section-head">
        <div>
          <h3>選取賓客建立群組</h3>
          <p>建立後可設定同桌、鄰桌或分開安排。</p>
        </div>
        <button
          className="btn btn-primary"
          type="submit"
          form={formId}
          disabled={selectedIds.length === 0}
        >
          建立選取群組
        </button>
      </div>
      <form id={formId} onSubmit={handleSubmit}>
        <GroupCreateFormFields {...fields} />
      </form>
    </section>
  );
}
