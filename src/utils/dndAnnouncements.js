/** Traditional Chinese screen reader text for dragging guests with dnd-kit. */

export const dndScreenReaderInstructions = {
  draggable: '按空白鍵或 Enter 拿起賓客，用方向鍵移到目標座位或未分配名單，再按一次放下；按 Escape 取消。',
};

function describeGuest(state, active) {
  const id = active?.data?.current?.guestId ?? active?.id;
  return (state.guests ?? []).find(guest => guest.id === id)?.name ?? '賓客';
}

function describeTarget(state, over) {
  if (!over) return '';
  const data = over.data?.current ?? {};
  if (!data.tableId) return '未分配名單';

  const table = (state.tables ?? []).find(item => item.id === data.tableId);
  if (!table) return '桌次';
  if (!Number.isInteger(data.seatIndex)) return table.label;

  const occupant = (state.guests ?? []).find(guest => guest.id === table.guestIds?.[data.seatIndex]);
  return `${table.label} 第 ${data.seatIndex + 1} 座（${occupant ? `目前是${occupant.name}` : '空位'}）`;
}

export function createDndAnnouncements(state) {
  return {
    onDragStart: ({ active }) => `已拿起${describeGuest(state, active)}。`,
    onDragOver: ({ active, over }) => (over
      ? `${describeGuest(state, active)}移到${describeTarget(state, over)}上方。`
      : `${describeGuest(state, active)}目前不在任何座位上方。`),
    onDragEnd: ({ active, over }) => (over
      ? `在${describeTarget(state, over)}放下${describeGuest(state, active)}。`
      : `已放下${describeGuest(state, active)}，座位沒有變動。`),
    onDragCancel: ({ active }) => `已取消移動${describeGuest(state, active)}。`,
  };
}
