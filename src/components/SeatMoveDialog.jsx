import { useId, useRef, useState } from 'react';
import './SeatMenu.css';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import { normalizeTableCapacity } from '../utils/constants';
import { findGuestSeat } from '../utils/dndDrop';

function buildSeatOptions(table, guests, guestId) {
  if (!table) return [];
  return Array.from({ length: normalizeTableCapacity(table.seats) }, (_, index) => {
    const occupantId = table.guestIds?.[index] ?? null;
    const occupant = guests.find(guest => guest.id === occupantId);
    const isOwn = occupantId === guestId;
    const state = isOwn ? '目前座位' : occupant ? `與${occupant.name}交換` : '空位';
    return { index, label: `第 ${index + 1} 座（${state}）`, disabled: isOwn, occupied: Boolean(occupant) };
  });
}

/** Moving a seated guest without dragging: choose a table and a seat. */
export default function SeatMoveDialog({ guest, tables, guests, onConfirm, onClose }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const from = findGuestSeat(tables, guest.id);
  const [tableId, setTableId] = useState(from?.tableId ?? tables[0]?.id ?? '');
  const [chosenSeat, setChosenSeat] = useState(null);

  useDialogFocusScope({ containerRef: panelRef, onClose });

  const table = tables.find(item => item.id === tableId);
  const options = buildSeatOptions(table, guests, guest.id);
  const fallback = options.find(option => !option.disabled && !option.occupied)
    ?? options.find(option => !option.disabled);
  const seat = options.find(option => option.index === chosenSeat && !option.disabled) ?? fallback;

  const handleSubmit = event => {
    event.preventDefault();
    if (seat) onConfirm({ tableId, seatIndex: seat.index, occupied: seat.occupied });
  };

  return (
    <div className="seat-move" role="presentation">
      <form ref={panelRef} className="seat-move__panel" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onSubmit={handleSubmit}>
        <h2 id={titleId}>移動{guest.name}</h2>
        <label>
          <span>目標桌次</span>
          <select value={tableId} onChange={event => { setTableId(event.target.value); setChosenSeat(null); }}>
            {tables.map(item => (
              <option key={item.id} value={item.id}>
                {item.label}（{item.guestIds.filter(Boolean).length}/{normalizeTableCapacity(item.seats)}）
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>目標座位</span>
          <select value={seat?.index ?? ''} onChange={event => setChosenSeat(Number(event.target.value))}>
            {options.map(option => (
              <option key={option.index} value={option.index} disabled={option.disabled}>{option.label}</option>
            ))}
          </select>
        </label>
        <div className="seat-move__actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
          <button type="submit" className="btn btn-primary" disabled={!seat}>移動</button>
        </div>
      </form>
    </div>
  );
}
