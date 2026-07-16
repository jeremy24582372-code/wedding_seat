import { useId, useMemo, useRef, useState } from 'react';
import { getCategoryVisual } from '../utils/constants';
import {
  GROUP_PREFERENCES,
  getGroupPreferenceLabel,
} from '../utils/guestGroups';
import GroupMemberPicker from './GroupMemberPicker';
import LockBadge from './LockBadge';

const STATUS_LABELS = {
  complete: '已完整安排',
  partial: '尚有未分配',
  split: '已拆桌',
  violation: '規則待修正',
};

function formatGuestTableLabel(guest, tableById) {
  return guest.tableId ? tableById.get(guest.tableId)?.label ?? '未知桌次' : '未分配';
}

function AvoidSameTableGuestPicker({
  allGuests,
  currentGuestIds,
  selectedGuestIds,
  tableById,
  onChange,
}) {
  const [search, setSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const triggerRef = useRef(null);
  const reactId = useId();
  const menuId = `group-avoid-menu-${reactId.replaceAll(':', '')}`;

  const eligibleGuests = useMemo(() => {
    const currentIds = new Set(currentGuestIds ?? []);
    return (allGuests ?? []).filter(guest => !currentIds.has(guest.id));
  }, [allGuests, currentGuestIds]);

  const availableGuests = useMemo(() => {
    const query = search.trim().toLowerCase();
    return eligibleGuests
      .filter(guest => {
        if (!query) return true;
        const tableLabel = formatGuestTableLabel(guest, tableById);
        return `${guest.name} ${guest.category} ${guest.diet ?? ''} ${tableLabel}`.toLowerCase().includes(query);
      })
      .slice(0, 40);
  }, [eligibleGuests, search, tableById]);

  const eligibleGuestIds = useMemo(
    () => new Set(eligibleGuests.map(guest => guest.id)),
    [eligibleGuests]
  );
  const selectedValues = (selectedGuestIds ?? []).filter(guestId => eligibleGuestIds.has(guestId));
  const selectedValueSet = new Set(selectedValues);
  const hasEligibleGuests = eligibleGuests.length > 0;

  const commitSelection = (nextGuestIds) => {
    onChange(Array.from(new Set(
      nextGuestIds.filter(guestId => eligibleGuestIds.has(guestId))
    )));
  };

  const toggleGuest = (guestId, checked) => {
    if (!checked) {
      commitSelection(selectedValues.filter(id => id !== guestId));
      return;
    }
    commitSelection([...selectedValues, guestId]);
  };

  const selectVisibleGuests = () => {
    commitSelection([
      ...selectedValues,
      ...availableGuests.map(guest => guest.id),
    ]);
  };

  const closeOnOutsideBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setDropdownOpen(false);
    }
  };

  const handleMenuKeyDown = (event) => {
    if (event.key === 'Escape' && dropdownOpen) {
      event.preventDefault();
      event.stopPropagation();
      setDropdownOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  return (
    <div className="group-card__avoid-picker" aria-label="避免同桌賓客">
      <div className="group-card__add-member-fields">
        <label>
          <span>搜尋避免同桌賓客</span>
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="姓名、分類、桌次或飲食"
          />
        </label>
        <div className="group-card__member-menu-field">
          <span>避免同桌賓客</span>
          <div
            className="group-card__member-menu"
            onBlur={closeOnOutsideBlur}
            onKeyDown={handleMenuKeyDown}
          >
            <button
              ref={triggerRef}
              type="button"
              className="group-card__member-menu-trigger"
              onClick={() => setDropdownOpen(open => !open)}
              disabled={!hasEligibleGuests}
              aria-expanded={dropdownOpen}
              aria-controls={dropdownOpen ? menuId : undefined}
            >
              <span>{selectedValues.length > 0 ? `已選 ${selectedValues.length} 位` : '選擇要避免同桌的賓客'}</span>
              <span aria-hidden="true">▾</span>
            </button>
            {dropdownOpen ? (
              <div
                className="group-card__member-menu-popover"
                id={menuId}
                role="group"
                aria-label="選擇避免同桌的賓客"
              >
                <div className="group-card__member-menu-actions">
                  <button type="button" onClick={selectVisibleGuests} disabled={availableGuests.length === 0}>
                    全選顯示
                  </button>
                  <button type="button" onClick={() => commitSelection([])} disabled={selectedValues.length === 0}>
                    清除
                  </button>
                </div>
                <div className="group-card__member-checklist">
                  {availableGuests.length > 0 ? availableGuests.map(guest => (
                    <label className="group-card__member-check-option" key={guest.id}>
                      <input
                        type="checkbox"
                        checked={selectedValueSet.has(guest.id)}
                        onChange={event => toggleGuest(guest.id, event.target.checked)}
                      />
                      <span className="group-card__member-check-text">
                        <strong>{guest.name}</strong>
                        <small>
                          {guest.category} · {formatGuestTableLabel(guest, tableById)}
                        </small>
                      </span>
                    </label>
                  )) : (
                    <small className="group-card__member-menu-empty">
                      {hasEligibleGuests ? '沒有符合搜尋的賓客。' : '目前沒有其他可設定的賓客。'}
                    </small>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <small className="group-card__avoid-summary">
        {selectedValues.length > 0
          ? `已設定 ${selectedValues.length} 位；自動排座會避免與本群組同桌。`
          : '未設定避免同桌賓客。'}
      </small>
    </div>
  );
}

export default function GroupCard({
  group,
  isMobile,
  allGuests,
  guestById,
  tableById,
  lockedAssignments,
  stats,
  onUpdateGroup,
  onAddMember,
  onRemoveGuest,
  onRemoveGroup,
  onToggleGroupLock,
  onToggleGuestLock,
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsToggleRef = useRef(null);
  const reactId = useId();
  const advancedBeforeId = `group-settings-before-${reactId.replaceAll(':', '')}`;
  const advancedAfterId = `group-settings-after-${reactId.replaceAll(':', '')}`;

  const members = useMemo(
    () => group.guestIds.map(id => guestById.get(id)).filter(Boolean),
    [group.guestIds, guestById]
  );
  const lockedCount = members.filter(guest => lockedAssignments?.[guest.id]).length;
  const tableLabels = Array.from(new Set(
    members.map(guest => formatGuestTableLabel(guest, tableById))
  )).filter(Boolean);
  const allowSplit = group.allowSplit !== false;
  const status = stats?.status ?? 'partial';
  const priority = group.priority ?? 50;

  const commitName = (value) => {
    const trimmed = value.trim();
    if (trimmed && trimmed !== group.name) onUpdateGroup(group.id, { name: trimmed });
  };

  const commitNotes = (value) => {
    if (value !== (group.notes ?? '')) onUpdateGroup(group.id, { notes: value });
  };

  const updateNumber = (field, value, fallback) => {
    const parsed = Number(value);
    onUpdateGroup(group.id, {
      [field]: Number.isFinite(parsed) ? Math.floor(parsed) : fallback,
    });
  };

  const handleRemoveGroup = () => {
    if (!confirmRemove) {
      setConfirmRemove(true);
      return;
    }
    setConfirmRemove(false);
    onRemoveGroup(group.id);
  };

  const handleAdvancedFocus = () => {
    setDetailsOpen(true);
  };

  const handleAdvancedKeyDown = (event) => {
    if (!isMobile || event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    setDetailsOpen(false);
    detailsToggleRef.current?.focus({ preventScroll: true });
  };

  return (
    <article
      className={[
        'group-card',
        group.locked ? 'group-card--locked' : '',
        stats?.violatesRule ? 'group-card--violation' : '',
      ].filter(Boolean).join(' ')}
    >
      <header className="group-card__header">
        <div className="group-card__title-block">
          <div className="group-card__title-row">
            <input
              key={group.id + ':name:' + group.name}
              className="group-card__name"
              defaultValue={group.name}
              onBlur={event => commitName(event.currentTarget.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') event.currentTarget.blur();
                if (event.key === 'Escape') {
                  event.currentTarget.value = group.name;
                  event.currentTarget.blur();
                }
              }}
              aria-label="群組名稱"
            />
          </div>
          <div className="group-card__title-meta">
            <span>{members.length} 位 · {getGroupPreferenceLabel(group.preference)}</span>
            <span className="group-card__priority-hint">優先權 {priority}，數值越大自動排位排越前面</span>
          </div>
        </div>
        <div className="group-card__header-actions">
          <LockBadge locked={group.locked} />
          <button type="button" onClick={() => onToggleGroupLock(group.id, !group.locked)}>
            {group.locked ? '解除群組鎖定' : '鎖定全組'}
          </button>
          <button
            type="button"
            className={confirmRemove ? 'group-card__danger group-card__danger--confirm' : 'group-card__danger'}
            onClick={handleRemoveGroup}
          >
            {confirmRemove ? '確認解除' : '解除群組'}
          </button>
        </div>
      </header>

      <div className={'group-card__rule-status group-card__rule-status--' + status}>
        <div>
          <span>群組狀態</span>
          <strong>{STATUS_LABELS[status] ?? '尚有未分配'}</strong>
        </div>
        <div>
          <span>安排進度</span>
          <strong>{stats?.assigned ?? 0}/{stats?.total ?? members.length}</strong>
        </div>
        <div>
          <span>桌數</span>
          <strong>{stats?.tableCount ?? tableLabels.length}</strong>
        </div>
        <div>
          <span>未分配</span>
          <strong>{stats?.unassigned ?? members.length}</strong>
        </div>
      </div>

      <div
        className="group-card__advanced group-card__advanced--before-members"
        id={advancedBeforeId}
        hidden={isMobile && !detailsOpen}
        onFocusCapture={handleAdvancedFocus}
        onPointerDownCapture={handleAdvancedFocus}
        onKeyDown={handleAdvancedKeyDown}
      >
        <div className="group-card__meta group-card__meta--advanced">
          <label>
            <span>偏好</span>
            <select
              value={group.preference}
              onChange={event => onUpdateGroup(group.id, { preference: event.target.value })}
            >
              {GROUP_PREFERENCES.map(item => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>優先權</span>
            <input
              type="number"
              min="0"
              max="100"
              value={priority}
              onChange={event => updateNumber('priority', event.target.value, 50)}
            />
          </label>
          <label className="group-card__checkbox-field">
            <span>拆桌規則</span>
            <input
              type="checkbox"
              checked={allowSplit}
              onChange={event => onUpdateGroup(group.id, { allowSplit: event.target.checked })}
            />
            <strong>{allowSplit ? '允許必要時拆桌' : '必須同桌'}</strong>
          </label>
          <label>
            <span>拆桌每桌最少</span>
            <input
              type="number"
              min="1"
              max="16"
              value={group.minPerSplitTable ?? 1}
              disabled={!allowSplit}
              onChange={event => updateNumber('minPerSplitTable', event.target.value, 1)}
            />
          </label>
          <div className="group-card__table-state">
            <span>目前桌次</span>
            <strong>{tableLabels.length > 0 ? tableLabels.join('、') : '未分配'}</strong>
          </div>
          <div className="group-card__table-state">
            <span>鎖定</span>
            <strong>{lockedCount}/{members.length}</strong>
          </div>
        </div>

        <AvoidSameTableGuestPicker
          allGuests={allGuests}
          currentGuestIds={group.guestIds}
          selectedGuestIds={group.avoidSameTableGuestIds ?? []}
          tableById={tableById}
          onChange={avoidSameTableGuestIds => onUpdateGroup(group.id, { avoidSameTableGuestIds })}
        />
      </div>

      <div className="group-card__members">
        {members.map(guest => {
          const visual = getCategoryVisual(guest.category);
          const locked = Boolean(lockedAssignments?.[guest.id]);
          return (
            <div className="group-card__member" key={guest.id}>
              <span
                className="group-card__member-dot"
                style={{ '--member-color': visual.color }}
                aria-hidden="true"
              />
              <div>
                <strong>{guest.name}</strong>
                <small>{visual.label} · {formatGuestTableLabel(guest, tableById)}</small>
              </div>
              <LockBadge locked={locked} compact />
              <div className="group-card__member-actions">
                <button type="button" onClick={() => onToggleGuestLock(guest.id, !locked)}>
                  {locked ? '解鎖' : '鎖定'}
                </button>
                <button type="button" onClick={() => onRemoveGuest(group.id, guest.id)}>
                  拆出
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        ref={detailsToggleRef}
        type="button"
        className="group-card__details-toggle"
        aria-expanded={detailsOpen}
        aria-controls={`${advancedBeforeId} ${advancedAfterId}`}
        onClick={() => setDetailsOpen(open => !open)}
      >
        <span>{detailsOpen ? '收合群組設定' : '群組設定'}</span>
        <span aria-hidden="true">{detailsOpen ? '−' : '＋'}</span>
      </button>

      <div
        className="group-card__advanced group-card__advanced--after-members"
        id={advancedAfterId}
        hidden={isMobile && !detailsOpen}
        onFocusCapture={handleAdvancedFocus}
        onPointerDownCapture={handleAdvancedFocus}
        onKeyDown={handleAdvancedKeyDown}
      >
        <GroupMemberPicker
          allGuests={allGuests}
          currentGuestIds={group.guestIds}
          tableById={tableById}
          onAddMember={guestIds => onAddMember(group.id, guestIds)}
        />

        <label className="group-card__notes">
          <span>備註</span>
          <textarea
            key={group.id + ':notes:' + (group.notes ?? '')}
            defaultValue={group.notes ?? ''}
            onBlur={event => commitNotes(event.currentTarget.value)}
            maxLength={200}
            placeholder="例如長輩同桌、朋友希望靠近、需分開安排"
          />
        </label>
      </div>
    </article>
  );
}
