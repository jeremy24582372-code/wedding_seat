import { useMemo, useState } from 'react';
import { getCategoryVisual } from '../utils/constants';
import {
  GROUP_COLORS,
  GROUP_ICONS,
  GROUP_PREFERENCES,
  getGroupPreferenceLabel,
} from '../utils/guestGroups';
import GroupMemberPicker from './GroupMemberPicker';
import LockBadge from './LockBadge';

const ICON_LABELS = {
  family: '家人',
  friends: '朋友',
  work: '同事',
  vip: '貴賓',
  meal: '餐飲',
  custom: '自訂',
};

const STATUS_LABELS = {
  complete: '已完整安排',
  partial: '尚有未分配',
  split: '已拆桌',
  violation: '規則待修正',
};

export default function GroupCard({
  group,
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

  const members = useMemo(
    () => group.guestIds.map(id => guestById.get(id)).filter(Boolean),
    [group.guestIds, guestById]
  );
  const lockedCount = members.filter(guest => lockedAssignments?.[guest.id]).length;
  const tableLabels = Array.from(new Set(
    members.map(guest => guest.tableId ? tableById.get(guest.tableId)?.label : '未分配')
  )).filter(Boolean);
  const groupColor = group.color ?? GROUP_COLORS[0];
  const groupIcon = group.icon ?? 'custom';
  const allowSplit = group.allowSplit !== false;
  const status = stats?.status ?? 'partial';

  const commitName = (value) => {
    const trimmed = value.trim();
    if (trimmed && trimmed !== group.name) onUpdateGroup(group.id, { name: trimmed });
  };

  const commitNotes = (value) => {
    if (value !== (group.notes ?? '')) onUpdateGroup(group.id, { notes: value });
  };

  const commitZone = (field, value) => {
    const nextValue = value.trim();
    if (nextValue !== (group[field] ?? '')) onUpdateGroup(group.id, { [field]: nextValue });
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

  return (
    <article
      className={[
        'group-card',
        group.locked ? 'group-card--locked' : '',
        stats?.violatesRule ? 'group-card--violation' : '',
      ].filter(Boolean).join(' ')}
      style={{ '--group-color': groupColor }}
    >
      <header className="group-card__header">
        <div className="group-card__title-block">
          <div className="group-card__title-row">
            <span className="group-card__icon" aria-hidden="true">{ICON_LABELS[groupIcon]?.slice(0, 1) ?? '群'}</span>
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
          <span>{members.length} 位 · {getGroupPreferenceLabel(group.preference)} · 優先權 {group.priority ?? 50}</span>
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
          <span>圖示</span>
          <select
            value={groupIcon}
            onChange={event => onUpdateGroup(group.id, { icon: event.target.value })}
          >
            {GROUP_ICONS.map(icon => (
              <option key={icon} value={icon}>{ICON_LABELS[icon] ?? icon}</option>
            ))}
          </select>
        </label>
        <label>
          <span>優先權</span>
          <input
            type="number"
            min="1"
            max="99"
            value={group.priority ?? 50}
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
        <label>
          <span>偏好區域</span>
          <input
            key={group.id + ':preferred:' + (group.preferredZone ?? '')}
            defaultValue={group.preferredZone ?? ''}
            onBlur={event => commitZone('preferredZone', event.currentTarget.value)}
            placeholder="例如靠入口左側、靠近長輩桌"
          />
        </label>
        <label>
          <span>避免區域</span>
          <input
            key={group.id + ':avoided:' + (group.avoidedZone ?? '')}
            defaultValue={group.avoidedZone ?? ''}
            onBlur={event => commitZone('avoidedZone', event.currentTarget.value)}
            placeholder="例如音響旁、出入口"
          />
        </label>
        <div className="group-card__table-state">
          <span>鎖定</span>
          <strong>{lockedCount}/{members.length}</strong>
        </div>
      </div>

      <div className="group-card__swatches" aria-label="群組顏色">
        {GROUP_COLORS.map(color => (
          <button
            key={color}
            type="button"
            className={color === groupColor ? 'group-card__swatch group-card__swatch--active' : 'group-card__swatch'}
            style={{ '--swatch-color': color }}
            onClick={() => onUpdateGroup(group.id, { color })}
            aria-label={'設定群組顏色 ' + color}
            aria-pressed={color === groupColor}
          />
        ))}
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
                <small>{visual.label} · {guest.tableId ? tableById.get(guest.tableId)?.label : '未分配'}</small>
              </div>
              <LockBadge locked={locked} compact />
              <button type="button" onClick={() => onToggleGuestLock(guest.id, !locked)}>
                {locked ? '解鎖' : '鎖定'}
              </button>
              <button type="button" onClick={() => onRemoveGuest(group.id, guest.id)}>
                拆出
              </button>
            </div>
          );
        })}
      </div>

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
    </article>
  );
}
