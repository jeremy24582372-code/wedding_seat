import { useState } from 'react';
import {
  MAX_TABLE_CAPACITY,
  MAX_VENUE_LABEL_FONT_SIZE,
  MIN_TABLE_CAPACITY,
  MIN_VENUE_ELEMENT_HEIGHT,
  MIN_VENUE_ELEMENT_WIDTH,
  MIN_VENUE_LABEL_FONT_SIZE,
  TABLE_TYPES,
  defaultTablePosition,
  isRotatableTableType,
  normalizeTableRotation,
  normalizeVenueLabelFontSize,
} from '../utils/constants';
import {
  CANVAS_LAYER_TABLE,
  CANVAS_LAYER_VENUE,
  canvasLayerKey,
  makeCanvasLayerRef,
  normalizeCanvasLayerOrder,
} from '../utils/canvasLayerOrder';
import { clampInspectorNumber } from '../utils/mobileInspector';
import './MobileObjectInspector.css';

export default function MobileObjectInspector({
  selection = { tableIds: [], venueElementIds: [] },
  tables = [],
  positions = {},
  venueElements = [],
  canvasLayerOrder = [],
  tablesLocked = false,
  onRenameTable = () => {},
  onUpdateTablePosition = () => {},
  onUpdateTableSettings = () => {},
  onRemoveTable = () => {},
  onToggleTablesLocked = () => {},
  onUpdateVenueElement = () => {},
  onDuplicateVenueElement = () => {},
  onRemoveVenueElement = () => {},
  onReorderCanvasLayer = () => {},
}) {
  const selectedTables = tables.filter(table => selection.tableIds?.includes(table.id));
  const selectedVenueElements = venueElements.filter(element => selection.venueElementIds?.includes(element.id));
  const selectedCount = selectedTables.length + selectedVenueElements.length;

  if (selectedCount === 0) {
    return (
      <div className="mobile-inspector__empty">
        <strong>請先在畫布選取桌次或場地物件</strong>
        <span>選取後可在此精確調整位置、大小、方向與圖層。</span>
      </div>
    );
  }

  if (selectedCount > 1) {
    return (
      <div className="mobile-inspector__empty">
        <strong>已選取 {selectedCount} 個項目</strong>
        <span>多選對齊請使用畫布控制；若要精確編輯，請只保留一個選取項目。</span>
      </div>
    );
  }

  const selectedTable = selectedTables[0];
  if (selectedTable) {
    const tableIndex = tables.findIndex(table => table.id === selectedTable.id);
    const position = positions[selectedTable.id] ?? defaultTablePosition(tableIndex);
    const layerRef = makeCanvasLayerRef(CANVAS_LAYER_TABLE, selectedTable.id);
    const occupiedCount = (selectedTable.guestIds ?? []).filter(Boolean).length;

    return (
      <InspectorForm title={selectedTable.label || '未命名桌次'}>
        <TextField
          key={`${selectedTable.id}:label:${selectedTable.label}`}
          label="桌次名稱"
          value={selectedTable.label ?? ''}
          disabled={tablesLocked}
          onCommit={value => onRenameTable(selectedTable.id, value)}
        />
        <CoordinateFields
          x={position.x}
          y={position.y}
          disabled={tablesLocked}
          onChange={patch => onUpdateTablePosition(selectedTable.id, { ...position, ...patch })}
        />
        <label className="mobile-inspector__field">
          <span>桌型</span>
          <select
            value={selectedTable.type ?? 'round'}
            onChange={event => onUpdateTableSettings(selectedTable.id, { type: event.target.value })}
            disabled={tablesLocked}
          >
            {TABLE_TYPES.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
          </select>
        </label>
        <NumberField
          label="座位數"
          value={selectedTable.seats ?? 10}
          min={Math.max(MIN_TABLE_CAPACITY, occupiedCount)}
          max={MAX_TABLE_CAPACITY}
          disabled={tablesLocked}
          onChange={value => onUpdateTableSettings(selectedTable.id, { seats: value })}
        />
        {isRotatableTableType(selectedTable.type) ? (
          <NumberField
            label="旋轉角度"
            value={normalizeTableRotation(selectedTable.rotation, selectedTable.type)}
            min={0}
            max={359}
            disabled={tablesLocked}
            onChange={value => onUpdateTableSettings(selectedTable.id, {
              rotation: normalizeTableRotation(value, selectedTable.type),
            })}
          />
        ) : null}
        <button
          type="button"
          className={`mobile-inspector__lock${tablesLocked ? ' mobile-inspector__lock--active' : ''}`}
          onClick={onToggleTablesLocked}
          aria-pressed={tablesLocked}
        >
          {tablesLocked ? '解鎖所有桌次位置' : '鎖定所有桌次位置'}
        </button>
        <LayerActions
          layerRef={layerRef}
          order={normalizeCanvasLayerOrder(canvasLayerOrder, tables, venueElements)}
          onReorderCanvasLayer={onReorderCanvasLayer}
          disabled={tablesLocked}
        />
        <button
          type="button"
          className="mobile-inspector__danger"
          onClick={() => onRemoveTable(selectedTable.id)}
          disabled={tablesLocked}
        >
          刪除此桌
        </button>
      </InspectorForm>
    );
  }

  const element = selectedVenueElements[0];
  const layerRef = makeCanvasLayerRef(CANVAS_LAYER_VENUE, element.id);
  return (
    <InspectorForm title={element.label || '未命名場地物件'}>
      <TextField
        key={`${element.id}:label:${element.label}`}
        label="物件名稱"
        value={element.label ?? ''}
        disabled={element.locked}
        onCommit={value => onUpdateVenueElement(element.id, { label: value })}
      />
      <CoordinateFields
        x={element.x ?? 0}
        y={element.y ?? 0}
        disabled={element.locked}
        onChange={patch => onUpdateVenueElement(element.id, patch)}
      />
      <div className="mobile-inspector__grid">
        <NumberField
          label="寬度"
          value={element.width ?? 160}
          min={MIN_VENUE_ELEMENT_WIDTH}
          disabled={element.locked}
          onChange={value => onUpdateVenueElement(element.id, { width: value })}
        />
        <NumberField
          label="高度"
          value={element.height ?? 64}
          min={MIN_VENUE_ELEMENT_HEIGHT}
          disabled={element.locked}
          onChange={value => onUpdateVenueElement(element.id, { height: value })}
        />
      </div>
      <div className="mobile-inspector__grid">
        <NumberField
          label="旋轉角度"
          value={Math.round(element.rotation ?? 0)}
          min={0}
          max={359}
          disabled={element.locked}
          onChange={value => onUpdateVenueElement(element.id, { rotation: value })}
        />
        <NumberField
          label="文字大小"
          value={normalizeVenueLabelFontSize(element.labelFontSize)}
          min={MIN_VENUE_LABEL_FONT_SIZE}
          max={MAX_VENUE_LABEL_FONT_SIZE}
          disabled={element.locked}
          onChange={value => onUpdateVenueElement(element.id, {
            labelFontSize: normalizeVenueLabelFontSize(value),
          })}
        />
      </div>
      <button
        type="button"
        className={`mobile-inspector__lock${element.locked ? ' mobile-inspector__lock--active' : ''}`}
        onClick={() => onUpdateVenueElement(element.id, { locked: !element.locked })}
        aria-pressed={Boolean(element.locked)}
      >
        {element.locked ? '解鎖此物件' : '鎖定此物件'}
      </button>
      <LayerActions
        layerRef={layerRef}
        order={normalizeCanvasLayerOrder(canvasLayerOrder, tables, venueElements)}
        onReorderCanvasLayer={onReorderCanvasLayer}
        disabled={element.locked}
      />
      <div className="mobile-inspector__actions">
        <button type="button" onClick={() => onDuplicateVenueElement(element.id)} disabled={element.locked}>複製物件</button>
        <button
          type="button"
          className="mobile-inspector__danger"
          onClick={() => onRemoveVenueElement(element.id)}
          disabled={element.locked}
        >
          刪除物件
        </button>
      </div>
    </InspectorForm>
  );
}

function InspectorForm({ title, children }) {
  return (
    <div className="mobile-inspector">
      <div className="mobile-inspector__summary">
        <span>目前選取</span>
        <strong>{title}</strong>
      </div>
      <div className="mobile-inspector__form">{children}</div>
    </div>
  );
}

function TextField({ label, value, onCommit, disabled = false }) {
  const [draft, setDraft] = useState(value);
  const commit = event => onCommit(event.currentTarget.value);
  return (
    <label className="mobile-inspector__field">
      <span>{label}</span>
      <input
        type="text"
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={commit}
        disabled={disabled}
        onKeyDown={event => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
    </label>
  );
}

function CoordinateFields({ x, y, onChange, disabled = false }) {
  return (
    <div className="mobile-inspector__grid">
      <NumberField label="X 座標" value={Math.round(x)} min={0} disabled={disabled} onChange={value => onChange({ x: value })} />
      <NumberField label="Y 座標" value={Math.round(y)} min={0} disabled={disabled} onChange={value => onChange({ y: value })} />
    </div>
  );
}

function NumberField({ label, value, min, max, disabled = false, onChange }) {
  return (
    <label className="mobile-inspector__field">
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        value={Number.isFinite(Number(value)) ? Math.round(Number(value)) : ''}
        min={min}
        max={max}
        disabled={disabled}
        onChange={event => {
          const nextValue = clampInspectorNumber(event.target.value, { min, max });
          if (nextValue !== null) onChange(nextValue);
        }}
      />
    </label>
  );
}

function LayerActions({ layerRef, order, onReorderCanvasLayer, disabled = false }) {
  const index = order.findIndex(item => canvasLayerKey(item) === canvasLayerKey(layerRef));
  const isBottom = index <= 0;
  const isTop = index < 0 || index >= order.length - 1;

  return (
    <fieldset className="mobile-inspector__layers">
      <legend>圖層順序</legend>
      <button type="button" disabled={disabled || isTop} onClick={() => onReorderCanvasLayer(layerRef, 'top')}>最上層</button>
      <button type="button" disabled={disabled || isTop} onClick={() => onReorderCanvasLayer(layerRef, 'up')}>上移</button>
      <button type="button" disabled={disabled || isBottom} onClick={() => onReorderCanvasLayer(layerRef, 'down')}>下移</button>
      <button type="button" disabled={disabled || isBottom} onClick={() => onReorderCanvasLayer(layerRef, 'bottom')}>最下層</button>
    </fieldset>
  );
}
