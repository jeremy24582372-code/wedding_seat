import { useRef, useState, useCallback, useMemo } from 'react';
import TableZone from './TableZone';
import './FloorPlan.css';
import { DEFAULT_CANVAS_WIDTH, DEFAULT_CANVAS_HEIGHT, defaultTablePosition } from '../utils/constants';
import { useFloorPlanSelection } from '../hooks/useFloorPlanSelection';
import { useFloorPlanTableDrag } from '../hooks/useFloorPlanTableDrag';
import { useFloorPlanViewport } from '../hooks/useFloorPlanViewport';
import {
  CANVAS_LAYER_TABLE,
  CANVAS_LAYER_VENUE,
  canvasLayerKey,
  normalizeCanvasLayerOrder,
} from '../utils/canvasLayerOrder';

const GRID_SIZES = [20, 40, 60, 80];
const TABLE_BOUNDS_WIDTH = 280;
function isAdditiveSelectionEvent(event) {
  return event.shiftKey || event.ctrlKey || event.metaKey;
}



/**
 * FloorPlan — A large, scrollable canvas where tables can be freely dragged.
 *
 * Two independent drag systems coexist:
 *  1. Table repositioning — handled here via pointer events on the drag-handle.
 *     We use pointer events (not dnd-kit) to avoid conflicting with guest DnD.
 *  2. Guest assignment — handled by dnd-kit in App.jsx (TableZone is a droppable).
 *
 * Alignment features:
 *  - Snap-to-Grid: tables snap to 40px grid on drag (toggle in controls)
 *  - Smart Guides: orange dashed guide lines appear when edges/centres align
 *  - Marquee selection: drag on empty canvas space to select multiple tables
 *
 * @param {object[]}  tables           - Array of table objects
 * @param {object}    guests           - All guest objects keyed by id
 * @param {object}    positions        - { [tableId]: { x, y } } — canvas coordinates
 * @param {function}  onUpdatePosition - (tableId, { x, y }) => void
 * @param {function}  onMoveOut        - (guestId) => void — move guest back to pool
 * @param {function}  onRename         - (tableId, label) => void
 * @param {function}  onRemove         - (tableId) => void
 */
export default function FloorPlan({
  tables,
  guests,
  positions,
  venueElements = [],
  canvasLayerOrder = [],
  onUpdatePosition,
  onMoveOut,
  onRename,
  onRemove,
  onEdit,
  onDelete,
  onUpdateTableSettings,
  onUpdateVenueElement,
  onDuplicateVenueElement,
  onRemoveVenueElement,
  onReorderCanvasLayer = () => {},
  onReorderCanvasLayerToIndex = () => {},
  onUndo = () => {},
  onRedo = () => {},
  canUndo = false,
  canRedo = false,
  lockedAssignments = {},
  tablesLocked = false,
  tableLockVersion = 0,
  onToggleTablesLocked = () => {},
  floorPlanSettings = {},
  onFloorPlanSettingsChange = () => {},
  isDraggingGuest = false,
}) {
  // ── Dynamic canvas dimensions from settings ────────────────
  const canvasWidth = floorPlanSettings.canvasWidth ?? DEFAULT_CANVAS_WIDTH;
  const canvasHeight = floorPlanSettings.canvasHeight ?? DEFAULT_CANVAS_HEIGHT;

  // ── Inline rename state ───────────────────────────────────────
  const [renamingTableId, setRenamingTableId] = useState(null);
  const [renameDraft, setRenameDraft]         = useState('');
  const renameInputRef = useRef(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [layerOpen, setLayerOpen] = useState(false);
  const [venueDrag, setVenueDrag] = useState(null);
  const [venueResize, setVenueResize] = useState(null);
  const [venueRotate, setVenueRotate] = useState(null);
  const [editingVenueId, setEditingVenueId] = useState(null);
  const [venueLabelDraft, setVenueLabelDraft] = useState('');
  const [selectedVenueElementIds, setSelectedVenueElementIds] = useState(() => new Set());
  const [draggedLayerIndex, setDraggedLayerIndex] = useState(null);
  const [dragOverLayerIndex, setDragOverLayerIndex] = useState(null);

  // Resolve position: use stored or compute default
  const getPos = useCallback((table, index) => {
    return table ? positions?.[table.id] ?? defaultTablePosition(index) : defaultTablePosition(index);
  }, [positions]);

  const {
    viewportRef,
    zoom,
    zoomIn,
    zoomOut,
    resetView,
    fitToView,
  } = useFloorPlanViewport({
    zoom: floorPlanSettings.zoom,
    onZoomChange: zoomValue => onFloorPlanSettingsChange(current => ({
      ...current,
      zoom: zoomValue,
    })),
  });

  const {
    selectedTableIds,
    selectionRect,
    clearSelectedTables,
    selectTableFromPointer: selectTableFromPointerBase,
    handleTableWrapperPointerDown,
    handleTableWrapperClickCapture,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleCanvasPointerUp,
  } = useFloorPlanSelection({ viewportRef });

  const selectTableFromPointer = useCallback((event, tableId) => {
    if (!isAdditiveSelectionEvent(event)) {
      setSelectedVenueElementIds(new Set());
    }
    selectTableFromPointerBase(event, tableId);
  }, [selectTableFromPointerBase]);


  const {
    guides,
    guidesEnabled,
    snapEnabled,
    gridSize,
    setGuidesEnabled,
    setSnapEnabled,
    getLivePosForTable,
    handleTableDragStart,
    handleTableDragMove,
    handleTableDragEnd,
  } = useFloorPlanTableDrag({
    tables,
    positions,
    zoom,
    selectedTableIds,
    getPos,
    onUpdatePosition,
    onSelectTableFromPointer: selectTableFromPointer,
    snapEnabled: floorPlanSettings.snapEnabled,
    guidesEnabled: floorPlanSettings.guidesEnabled,
    gridSize: floorPlanSettings.gridSize,
    canvasWidth,
    canvasHeight,
    onSnapEnabledChange: snapEnabledValue => onFloorPlanSettingsChange(current => ({
      ...current,
      snapEnabled: snapEnabledValue,
    })),
    onGuidesEnabledChange: guidesEnabledValue => onFloorPlanSettingsChange(current => ({
      ...current,
      guidesEnabled: guidesEnabledValue,
    })),
    onGridSizeChange: gridSizeValue => onFloorPlanSettingsChange(current => ({
      ...current,
      gridSize: gridSizeValue,
    })),
  });

  const cycleGridSize = useCallback(() => {
    const currentIndex = GRID_SIZES.indexOf(gridSize);
    const nextIndex = (currentIndex + 1) % GRID_SIZES.length;
    onFloorPlanSettingsChange(current => ({
      ...current,
      gridSize: GRID_SIZES[nextIndex],
    }));
  }, [gridSize, onFloorPlanSettingsChange]);

  const selectVenueElementFromPointer = useCallback((event, elementId) => {
    const additive = isAdditiveSelectionEvent(event);
    if (!additive) {
      clearSelectedTables();
    }

    setSelectedVenueElementIds(prev => {
      if (!additive) return new Set([elementId]);

      const next = new Set(prev);
      next.has(elementId) ? next.delete(elementId) : next.add(elementId);
      return next;
    });
  }, [clearSelectedTables]);

  const handleFloorPlanCanvasPointerDown = useCallback((event) => {
    if (
      event.button === 0 &&
      !isAdditiveSelectionEvent(event) &&
      !event.target.closest('.floor-plan__table-wrapper, .floor-plan__venue-element')
    ) {
      setSelectedVenueElementIds(new Set());
    }
    handleCanvasPointerDown(event);
  }, [handleCanvasPointerDown]);


  const handleVenuePointerDown = useCallback((event, element) => {
    if (element.locked) return;
    selectVenueElementFromPointer(event, element.id);
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setVenueDrag({
      id: element.id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: element.x ?? 0,
      startY: element.y ?? 0,
      width: element.width ?? 160,
      height: element.height ?? 64,
    });
  }, [selectVenueElementFromPointer]);

  const handleVenuePointerMove = useCallback((event) => {
    if (!venueDrag || venueDrag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const dx = (event.clientX - venueDrag.startClientX) / zoom;
    const dy = (event.clientY - venueDrag.startClientY) / zoom;
    const nextPosition = clampVenueElementPosition({
      x: venueDrag.startX + dx,
      y: venueDrag.startY + dy,
      width: venueDrag.width,
      height: venueDrag.height,
    }, canvasWidth, canvasHeight);

    setVenueDrag(current => {
      if (!current || current.pointerId !== event.pointerId) return current;
      return {
        ...current,
        currentX: nextPosition.x,
        currentY: nextPosition.y,
      };
    });
  }, [canvasHeight, canvasWidth, venueDrag, zoom]);

  const handleVenuePointerUp = useCallback((event) => {
    if (!venueDrag || venueDrag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const finalPosition = clampVenueElementPosition({
      x: venueDrag.currentX ?? venueDrag.startX,
      y: venueDrag.currentY ?? venueDrag.startY,
      width: venueDrag.width,
      height: venueDrag.height,
    }, canvasWidth, canvasHeight);

    if (finalPosition.x !== venueDrag.startX || finalPosition.y !== venueDrag.startY) {
      onUpdateVenueElement?.(venueDrag.id, finalPosition);
    }

    setVenueDrag(null);
  }, [canvasHeight, canvasWidth, onUpdateVenueElement, venueDrag]);

  // ── Venue element resize ──────────────────────────────────
  const handleVenueResizeStart = useCallback((event, element, corner) => {
    if (element.locked) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setVenueResize({
      id: element.id,
      corner,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: element.x ?? 0,
      startY: element.y ?? 0,
      startWidth: element.width ?? 160,
      startHeight: element.height ?? 64,
      rotation: element.rotation ?? 0,
    });
  }, []);

  const handleVenueResizeMove = useCallback((event) => {
    if (!venueResize || venueResize.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const dx = (event.clientX - venueResize.startClientX) / zoom;
    const dy = (event.clientY - venueResize.startClientY) / zoom;

    // Rotate the mouse delta into the element's local coordinate system
    const rad = -(venueResize.rotation ?? 0) * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const ldx = dx * cos - dy * sin;
    const ldy = dx * sin + dy * cos;

    const { corner, startWidth, startHeight, startX, startY } = venueResize;
    let nextWidth = startWidth;
    let nextHeight = startHeight;
    let nextX = startX;
    let nextY = startY;

    if (corner === 'se') {
      nextWidth = Math.max(48, Math.min(1200, startWidth + ldx));
      nextHeight = Math.max(32, Math.min(800, startHeight + ldy));
    } else if (corner === 'sw') {
      nextWidth = Math.max(48, Math.min(1200, startWidth - ldx));
      nextHeight = Math.max(32, Math.min(800, startHeight + ldy));
      nextX = startX + dx - (nextWidth - startWidth) * Math.cos((venueResize.rotation ?? 0) * Math.PI / 180) * -1 + dx;
      // For simplicity, anchor at center for non-SE corners
      const wDelta = startWidth - nextWidth;
      const rotRad = (venueResize.rotation ?? 0) * Math.PI / 180;
      nextX = startX + wDelta * Math.cos(rotRad);
      nextY = startY + wDelta * Math.sin(rotRad);
    } else if (corner === 'ne') {
      nextWidth = Math.max(48, Math.min(1200, startWidth + ldx));
      nextHeight = Math.max(32, Math.min(800, startHeight - ldy));
      const hDelta = startHeight - nextHeight;
      const rotRad = (venueResize.rotation ?? 0) * Math.PI / 180;
      nextX = startX - hDelta * Math.sin(rotRad);
      nextY = startY + hDelta * Math.cos(rotRad);
    } else if (corner === 'nw') {
      nextWidth = Math.max(48, Math.min(1200, startWidth - ldx));
      nextHeight = Math.max(32, Math.min(800, startHeight - ldy));
      const wDelta = startWidth - nextWidth;
      const hDelta = startHeight - nextHeight;
      const rotRad = (venueResize.rotation ?? 0) * Math.PI / 180;
      nextX = startX + wDelta * Math.cos(rotRad) - hDelta * Math.sin(rotRad);
      nextY = startY + wDelta * Math.sin(rotRad) + hDelta * Math.cos(rotRad);
    }

    setVenueResize(current => {
      if (!current || current.pointerId !== event.pointerId) return current;
      return { ...current, currentWidth: nextWidth, currentHeight: nextHeight, currentX: nextX, currentY: nextY };
    });
  }, [venueResize, zoom]);

  const handleVenueResizeUp = useCallback((event) => {
    if (!venueResize || venueResize.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const finalWidth = Math.round(venueResize.currentWidth ?? venueResize.startWidth);
    const finalHeight = Math.round(venueResize.currentHeight ?? venueResize.startHeight);
    const finalX = Math.round(venueResize.currentX ?? venueResize.startX);
    const finalY = Math.round(venueResize.currentY ?? venueResize.startY);

    if (finalWidth !== venueResize.startWidth || finalHeight !== venueResize.startHeight
        || finalX !== venueResize.startX || finalY !== venueResize.startY) {
      onUpdateVenueElement?.(venueResize.id, { width: finalWidth, height: finalHeight, x: finalX, y: finalY });
    }
    setVenueResize(null);
  }, [onUpdateVenueElement, venueResize]);

  // ── Venue element rotate ──────────────────────────────────
  const handleVenueRotateStart = useCallback((event, element) => {
    if (element.locked) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    // compute element center in viewport coordinates
    const elX = element.x ?? 0;
    const elY = element.y ?? 0;
    const elW = element.width ?? 160;
    const elH = element.height ?? 64;
    setVenueRotate({
      id: element.id,
      pointerId: event.pointerId,
      centerX: elX + elW / 2,
      centerY: elY + elH / 2,
      startRotation: element.rotation ?? 0,
      currentRotation: element.rotation ?? 0,
    });
  }, []);

  const handleVenueRotateMove = useCallback((event) => {
    if (!venueRotate || venueRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();

    // Get pointer position in canvas coordinates
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scrollLeft = viewportRef.current?.scrollLeft ?? 0;
    const scrollTop = viewportRef.current?.scrollTop ?? 0;
    const canvasX = (event.clientX - rect.left + scrollLeft) / zoom;
    const canvasY = (event.clientY - rect.top + scrollTop) / zoom;

    const angleDeg = Math.atan2(canvasY - venueRotate.centerY, canvasX - venueRotate.centerX) * 180 / Math.PI + 90;
    let nextRotation = ((angleDeg % 360) + 360) % 360;

    // Shift key: snap to 15° increments
    if (event.shiftKey) {
      nextRotation = Math.round(nextRotation / 15) * 15;
    }

    setVenueRotate(current => {
      if (!current || current.pointerId !== event.pointerId) return current;
      return { ...current, currentRotation: nextRotation };
    });
  }, [venueRotate, zoom, viewportRef]);

  const handleVenueRotateUp = useCallback((event) => {
    if (!venueRotate || venueRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const finalRotation = Math.round(venueRotate.currentRotation ?? venueRotate.startRotation);
    if (finalRotation !== venueRotate.startRotation) {
      onUpdateVenueElement?.(venueRotate.id, { rotation: finalRotation });
    }
    setVenueRotate(null);
  }, [onUpdateVenueElement, venueRotate]);

  const selectedTableCount = tables.reduce(
    (count, table) => count + (selectedTableIds.has(table.id) ? 1 : 0),
    0,
  );
  const selectedVenueElementCount = venueElements.reduce(
    (count, element) => count + (selectedVenueElementIds.has(element.id) ? 1 : 0),
    0,
  );
  const selectedAlignmentItemCount = tables.reduce(
    (count, table) => count + (!tablesLocked && selectedTableIds.has(table.id) ? 1 : 0),
    0,
  ) + venueElements.reduce(
    (count, element) => count + (!element.locked && selectedVenueElementIds.has(element.id) ? 1 : 0),
    0,
  );
  const canAlignSelectedItems = selectedAlignmentItemCount >= 2;
  const canCenterSelectedItems = selectedAlignmentItemCount >= 1;

  const layerItems = useMemo(
    () => buildFloorPlanLayerItems({ tables, venueElements, canvasLayerOrder }),
    [canvasLayerOrder, tables, venueElements]
  );
  const layerIndexByKey = useMemo(
    () => new Map(layerItems.map((item, index) => [canvasLayerKey(item.ref), index])),
    [layerItems]
  );
  const getLayerZIndex = useCallback((kind, id, { active = false } = {}) => {
    const orderIndex = layerIndexByKey.get(canvasLayerKey({ kind, id })) ?? 0;
    const baseZIndex = orderIndex + 1;
    return active ? 1000 + baseZIndex : baseZIndex;
  }, [layerIndexByKey]);

  const getSelectedAlignmentItems = useCallback(() => {
    const tableItems = tables
      .map((table, index) => ({ table, position: getPos(table, index) }))
      .filter(({ table }) => !tablesLocked && selectedTableIds.has(table.id))
      .map(({ table, position }) => ({
        type: 'table',
        id: table.id,
        position,
        width: TABLE_BOUNDS_WIDTH,
        alignX: x => onUpdatePosition(table.id, {
          ...position,
          x: clampTableX(x, canvasWidth),
        }),
        alignY: y => onUpdatePosition(table.id, {
          ...position,
          y: Math.max(0, Math.round(y)),
        }),
      }));

    const venueItems = venueElements
      .filter(element => !element.locked && selectedVenueElementIds.has(element.id))
      .map(element => {
        const position = { x: element.x ?? 0, y: element.y ?? 0 };
        return {
          type: 'venue',
          id: element.id,
          position,
          width: element.width ?? 160,
          alignX: x => onUpdateVenueElement?.(element.id, {
            x: clampVenueElementX(element, x, canvasWidth),
          }),
          alignY: y => onUpdateVenueElement?.(element.id, {
            y: clampVenueElementY(element, y, canvasHeight),
          }),
        };
      });

    return [...tableItems, ...venueItems];
  }, [canvasHeight, canvasWidth, getPos, onUpdatePosition, onUpdateVenueElement, selectedTableIds, selectedVenueElementIds, tables, tablesLocked, venueElements]);

  const alignSelectedItems = useCallback((axis) => {
    const selectedItems = getSelectedAlignmentItems();
    if (selectedItems.length < 2) return;

    const targetCoordinate = Math.round(
      selectedItems.reduce((sum, { position }) => sum + position[axis], 0)
        / selectedItems.length,
    );

    selectedItems.forEach(item => {
      if (axis === 'x') item.alignX(targetCoordinate);
      else item.alignY(targetCoordinate);
    });
  }, [getSelectedAlignmentItems]);

  const centerSelectedItems = useCallback(() => {
    const selectedItems = getSelectedAlignmentItems();
    if (selectedItems.length === 0) return;

    const bounds = selectedItems.reduce(
      (acc, item) => ({
        minX: Math.min(acc.minX, item.position.x),
        maxX: Math.max(acc.maxX, item.position.x + item.width),
      }),
      { minX: Infinity, maxX: -Infinity },
    );
    const offsetX = canvasWidth / 2 - (bounds.minX + bounds.maxX) / 2;

    selectedItems.forEach(item => item.alignX(item.position.x + offsetX));
  }, [canvasWidth, getSelectedAlignmentItems]);

  // ── Rename helpers ────────────────────────────────────────────
  const startRename = useCallback((e, table) => {
    e.stopPropagation();
    e.preventDefault();
    setRenamingTableId(table.id);
    setRenameDraft(table.label);
    requestAnimationFrame(() => renameInputRef.current?.select());
  }, []);

  const commitRename = useCallback((tableId) => {
    const trimmed = renameDraft.trim();
    if (trimmed) onRename(tableId, trimmed);
    setRenamingTableId(null);
  }, [renameDraft, onRename]);

  const cancelRename = useCallback((table) => {
    setRenameDraft(table.label);
    setRenamingTableId(null);
  }, []);

  const handleRenameKeyDown = useCallback((e, tableId, table) => {
    if (e.key === 'Enter')  { e.preventDefault(); commitRename(tableId); }
    if (e.key === 'Escape') { e.preventDefault(); cancelRename(table); }
  }, [commitRename, cancelRename]);

  return (
    <div className="floor-plan" id="floor-plan">
      {/* ── Controls overlay ─────────────────────────── */}
      <div className="floor-plan__controls floor-plan__control-panel" aria-label="場地視圖控制">
        <div className="floor-plan__control-group" aria-label="縮放與視角">
          <span className="floor-plan__control-label">視角</span>
          <button
            className="floor-plan__ctrl-btn"
            onClick={zoomIn}
            title="放大畫布 (Zoom In)"
            aria-label="放大"
          >＋</button>
          <button
            className="floor-plan__ctrl-btn"
            onClick={zoomOut}
            title="縮小畫布 (Zoom Out)"
            aria-label="縮小"
          >－</button>
          <button
            className="floor-plan__ctrl-btn"
            onClick={resetView}
            title="重置為預設視角"
            aria-label="重置視角"
          >⌂</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={() => fitToView(positions)}
            title="自動縮放至所有桌子可見"
            aria-label="全景適應"
          >全景</button>
        </div>
        <div className="floor-plan__control-group" aria-label="吸附與輔助線">
          <span className="floor-plan__control-label">排列</span>
          <button
            className={`floor-plan__ctrl-btn floor-plan__ctrl-btn--wide${snapEnabled ? ' floor-plan__ctrl-btn--active' : ''}`}
            onClick={() => setSnapEnabled(s => !s)}
            title={snapEnabled ? '停用格線吸附 — 桌子可自由放置' : '啟用格線吸附 — 桌子對齊方格'}
            aria-label={snapEnabled ? '停用格線吸附' : '啟用格線吸附'}
            aria-pressed={snapEnabled}
          >格線</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={cycleGridSize}
            title={`切換格線密度 — 目前 ${gridSize}px`}
            aria-label={`格線大小 ${gridSize}px`}
          >{gridSize}</button>
          <button
            className={`floor-plan__ctrl-btn floor-plan__ctrl-btn--wide${guidesEnabled ? ' floor-plan__ctrl-btn--active' : ''}`}
            onClick={() => setGuidesEnabled(s => !s)}
            title={guidesEnabled ? '停用智慧輔助線 — 不再顯示對齊參考線' : '啟用智慧輔助線 — 移動桌子時顯示對齊參考線'}
            aria-label={guidesEnabled ? '停用智慧輔助線' : '啟用智慧輔助線'}
            aria-pressed={guidesEnabled}
          >輔助</button>
        </div>
        <div className="floor-plan__control-group" aria-label="選取桌子對齊">
          <span className="floor-plan__control-label">對齊</span>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={() => alignSelectedItems('y')}
            disabled={!canAlignSelectedItems}
            title={canAlignSelectedItems ? '水平對齊 — 選取的桌子或物件排成一橫排' : '請先選取至少兩個未鎖定桌子或物件'}
            aria-label="水平對齊選取桌子或物件"
          >水平</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={() => alignSelectedItems('x')}
            disabled={!canAlignSelectedItems}
            title={canAlignSelectedItems ? '垂直對齊 — 選取的桌子或物件排成一直排' : '請先選取至少兩個未鎖定桌子或物件'}
            aria-label="垂直對齊選取桌子或物件"
          >垂直</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={centerSelectedItems}
            disabled={!canCenterSelectedItems}
            title={canCenterSelectedItems ? '置中 — 將選取桌子或物件左右置中到畫布中央' : '請先選取至少一個未鎖定桌子或物件'}
            aria-label="左右置中選取桌子或物件到畫布中央"
          >置中</button>
        </div>

        <div className="floor-plan__control-group" aria-label="桌子鎖定">
          <span className="floor-plan__control-label">安全</span>
          <button
            className={`floor-plan__ctrl-btn floor-plan__ctrl-btn--wide${tablesLocked ? ' floor-plan__ctrl-btn--active' : ''}`}
            onClick={onToggleTablesLocked}
            title={tablesLocked ? '解鎖桌子位置 — 允許移動桌子' : '鎖定桌子位置 — 防止誤移桌子'}
            aria-label={tablesLocked ? '解鎖桌子位置' : '鎖定桌子位置'}
            aria-pressed={tablesLocked}
          >鎖定</button>
        </div>
        {/* Precise position — single selected table */}
        {selectedTableCount === 1 && selectedVenueElementCount === 0 && !tablesLocked && (() => {
          const selectedId = [...selectedTableIds][0];
          const selectedTable = tables.find(t => t.id === selectedId);
          const selectedIndex = tables.findIndex(t => t.id === selectedId);
          const pos = getPos(selectedTable, selectedIndex);
          return (
            <div className="floor-plan__control-group" aria-label="精確定位">
              <span className="floor-plan__control-label">座標</span>
              <div className="floor-plan__pos-inputs">
                <label className="floor-plan__pos-field">
                  <span>X</span>
                  <input
                    type="number"
                    className="floor-plan__pos-input"
                    value={Math.round(pos.x)}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val)) onUpdatePosition(selectedId, { ...pos, x: Math.max(0, val) });
                    }}
                    min={0}
                    step={gridSize}
                    aria-label={`${selectedTable?.label ?? ''} X 座標`}
                  />
                </label>
                <label className="floor-plan__pos-field">
                  <span>Y</span>
                  <input
                    type="number"
                    className="floor-plan__pos-input"
                    value={Math.round(pos.y)}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val)) onUpdatePosition(selectedId, { ...pos, y: Math.max(0, val) });
                    }}
                    min={0}
                    step={gridSize}
                    aria-label={`${selectedTable?.label ?? ''} Y 座標`}
                  />
                </label>
              </div>
            </div>
          );
        })()}
        <span className="floor-plan__zoom-label">{Math.round(zoom * 100)}%</span>
      </div>

      <div className="floor-plan__help">
        <div className="floor-plan__help-bar">
          <button
            className="floor-plan__help-trigger"
            type="button"
            onClick={() => setHelpOpen(open => !open)}
            aria-expanded={helpOpen}
            aria-controls="floor-plan-help-panel"
          >
            {helpOpen ? '收合操作說明' : '操作說明'}
          </button>
          <button
            className="floor-plan__layer-trigger"
            type="button"
            onClick={() => setLayerOpen(open => !open)}
            aria-expanded={layerOpen}
            aria-controls="floor-plan-layer-panel"
          >
            {layerOpen ? '收合圖層' : '圖層'}
          </button>
          <div className="floor-plan__history-actions" aria-label="編輯操作">
            <button
              className="floor-plan__history-btn"
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              id="btn-undo"
              title="撤銷 (Ctrl+Z)"
              aria-label="撤銷上一步操作"
            >
              <span aria-hidden="true">↶</span>
            </button>
            <button
              className="floor-plan__history-btn"
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              id="btn-redo"
              title="重做 (Ctrl+Shift+Z)"
              aria-label="重做下一步操作"
            >
              <span aria-hidden="true">↷</span>
            </button>
          </div>
        </div>
        {helpOpen && (
          <div className="floor-plan__help-panel" id="floor-plan-help-panel">
            <strong>畫布操作</strong>
            <p>空白處拖曳框選；Ctrl 點選複選；拖曳桌名移動桌次。</p>
            <dl>
              <div>
                <dt>格線吸附</dt>
                <dd>{snapEnabled ? '開啟' : '關閉'}</dd>
              </div>
              <div>
                <dt>智慧輔助線</dt>
                <dd>{guidesEnabled ? '開啟' : '關閉'}</dd>
              </div>
              <div>
                <dt>桌子位置</dt>
                <dd>{tablesLocked ? '已鎖定，可安心拖曳賓客' : '可移動與刪除'}</dd>
              </div>
            </dl>
            <strong>快捷鍵</strong>
            <dl className="floor-plan__help-shortcuts">
              <div>
                <dt><kbd>Ctrl</kbd>+<kbd>Z</kbd></dt>
                <dd>撤銷</dd>
              </div>
              <div>
                <dt><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd></dt>
                <dd>重做</dd>
              </div>
              <div>
                <dt><kbd>Ctrl</kbd>+點選</dt>
                <dd>多選桌子</dd>
              </div>
              <div>
                <dt>拖曳框選</dt>
                <dd>框選桌子</dd>
              </div>
              <div>
                <dt>點擊已入座</dt>
                <dd>移回未分配</dd>
              </div>
            </dl>
          </div>
        )}
        {layerOpen && (
          <div className="floor-plan__layer-panel" id="floor-plan-layer-panel" aria-label="圖層順序">
            <div className="floor-plan__layer-header">
              <strong>圖層</strong>
              <span>上方顯示最上層</span>
            </div>
            <ol className="floor-plan__layer-list">
              {[...layerItems].reverse().map((item, displayIndex) => {
                const orderIndex = layerItems.length - 1 - displayIndex;
                const isTop = orderIndex === layerItems.length - 1;
                const isBottom = orderIndex === 0;
                const isDragging = draggedLayerIndex === orderIndex;
                const isDragOver = dragOverLayerIndex === orderIndex;
                return (
                  <li
                    key={canvasLayerKey(item.ref)}
                    className={`floor-plan__layer-item${isDragging ? ' floor-plan__layer-item--dragging' : ''}${isDragOver ? ' floor-plan__layer-item--drag-over' : ''}`}
                    data-layer-kind={item.ref.kind}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', canvasLayerKey(item.ref));
                      setDraggedLayerIndex(orderIndex);
                    }}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setDragOverLayerIndex(orderIndex);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault(); // Necessary to allow dropping
                      e.dataTransfer.dropEffect = 'move';
                    }}
                    onDragLeave={(e) => {
                      // Only clear if we are leaving the item itself
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                         if (dragOverLayerIndex === orderIndex) {
                           setDragOverLayerIndex(null);
                         }
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedLayerIndex !== null && draggedLayerIndex !== orderIndex) {
                        onReorderCanvasLayerToIndex(item.ref, draggedLayerIndex);
                      }
                      setDraggedLayerIndex(null);
                      setDragOverLayerIndex(null);
                    }}
                    onDragEnd={() => {
                      setDraggedLayerIndex(null);
                      setDragOverLayerIndex(null);
                    }}
                  >
                    <span className={`floor-plan__layer-kind floor-plan__layer-kind--${item.ref.kind}`} aria-hidden="true">
                      {item.ref.kind === CANVAS_LAYER_TABLE ? '桌' : '物'}
                    </span>
                    <span className="floor-plan__layer-name" title={item.label}>{item.label}</span>
                    <div className="floor-plan__layer-actions" aria-label={`${item.label} 圖層操作`}>
                      <button
                        type="button"
                        className="floor-plan__layer-btn"
                        onClick={() => onReorderCanvasLayer(item.ref, 'top')}
                        disabled={isTop}
                        title="移到最上層"
                        aria-label={`將 ${item.label} 移到最上層`}
                      >⇧</button>
                      <button
                        type="button"
                        className="floor-plan__layer-btn"
                        onClick={() => onReorderCanvasLayer(item.ref, 'up')}
                        disabled={isTop}
                        title="上移一層"
                        aria-label={`將 ${item.label} 上移一層`}
                      >↑</button>
                      <button
                        type="button"
                        className="floor-plan__layer-btn"
                        onClick={() => onReorderCanvasLayer(item.ref, 'down')}
                        disabled={isBottom}
                        title="下移一層"
                        aria-label={`將 ${item.label} 下移一層`}
                      >↓</button>
                      <button
                        type="button"
                        className="floor-plan__layer-btn"
                        onClick={() => onReorderCanvasLayer(item.ref, 'bottom')}
                        disabled={isBottom}
                        title="移到最下層"
                        aria-label={`將 ${item.label} 移到最下層`}
                      >⇩</button>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {/* ── Scrollable viewport ───────────────────────── */}
      <div
        className="floor-plan__viewport"
        ref={viewportRef}
        onPointerDown={handleFloorPlanCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
      >
        <div
          className="floor-plan__canvas-scroll-area"
          style={{
            width: Math.ceil(canvasWidth * zoom),
            height: Math.ceil(canvasHeight * zoom),
          }}
        >
          {/* Transformed canvas */}
          <div
            className="floor-plan__canvas"
            style={{
              width: canvasWidth,
              height: canvasHeight,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
              backgroundSize: `${gridSize}px ${gridSize}px, ${gridSize}px ${gridSize}px, ${gridSize}px ${gridSize}px`,
            }}
          >
          {/* ── Room label ── */}
          <div className="floor-plan__room-label">婚宴廳</div>


          {/* ── Venue elements ── */}
          {venueElements.map(element => {
            const liveVenuePosition = venueDrag?.id === element.id
              ? { x: venueDrag.currentX ?? element.x, y: venueDrag.currentY ?? element.y }
              : null;
            const liveResizeSize = venueResize?.id === element.id
              ? { width: venueResize.currentWidth ?? element.width, height: venueResize.currentHeight ?? element.height, x: venueResize.currentX ?? element.x, y: venueResize.currentY ?? element.y }
              : null;
            const liveRotation = venueRotate?.id === element.id
              ? venueRotate.currentRotation
              : null;

            const displayX = liveResizeSize?.x ?? liveVenuePosition?.x ?? element.x;
            const displayY = liveResizeSize?.y ?? liveVenuePosition?.y ?? element.y;
            const displayW = liveResizeSize?.width ?? element.width;
            const displayH = liveResizeSize?.height ?? element.height;
            const displayRotation = liveRotation ?? element.rotation ?? 0;
            const isResizing = venueResize?.id === element.id;
            const isRotating = venueRotate?.id === element.id;
            const isVenueSelected = selectedVenueElementIds.has(element.id);
            const isVenueActive = venueDrag?.id === element.id || isResizing || isRotating;

            return (
              <div
                key={element.id}
                data-venue-element-id={element.id}
                className={[
                  'floor-plan__venue-element',
                  'floor-plan__venue-element--' + (element.type ?? 'custom'),
                  element.locked ? 'floor-plan__venue-element--locked' : '',
                  venueDrag?.id === element.id ? 'floor-plan__venue-element--dragging' : '',
                  isResizing ? 'floor-plan__venue-element--resizing' : '',
                  isRotating ? 'floor-plan__venue-element--rotating' : '',
                  isVenueSelected ? 'floor-plan__venue-element--selected' : '',
                ].filter(Boolean).join(' ')}
                style={{
                  left: displayX,
                  top: displayY,
                  width: displayW,
                  height: displayH,
                  transform: displayRotation ? `rotate(${displayRotation}deg)` : undefined,
                  transformOrigin: 'center center',
                  zIndex: getLayerZIndex(CANVAS_LAYER_VENUE, element.id, { active: isVenueActive }),
                }}
                onPointerDown={event => handleVenuePointerDown(event, element)}
                onPointerMove={handleVenuePointerMove}
                onPointerUp={handleVenuePointerUp}
                onPointerCancel={handleVenuePointerUp}
                title={element.locked ? '場地元素已鎖定' : '拖曳移動場地元素'}
              >
              <div className={`floor-plan__venue-label-wrap${editingVenueId === element.id ? ' floor-plan__venue-label-wrap--editing' : ''}`}>
                <input
                  key={element.id + ':label:' + element.label}
                  className="floor-plan__venue-label"
                  value={editingVenueId === element.id ? venueLabelDraft : element.label}
                  disabled={element.locked}
                  onPointerDown={event => event.stopPropagation()}
                  onFocus={() => { setEditingVenueId(element.id); setVenueLabelDraft(element.label); }}
                  onChange={event => { if (editingVenueId === element.id) setVenueLabelDraft(event.target.value); }}
                  onKeyDown={event => {
                    if (event.key === 'Enter') { event.preventDefault(); onUpdateVenueElement?.(element.id, { label: venueLabelDraft }); setEditingVenueId(null); }
                    if (event.key === 'Escape') { event.preventDefault(); setEditingVenueId(null); }
                  }}
                  aria-label="場地元素名稱"
                />
                {editingVenueId === element.id && (
                  <div className="floor-plan__venue-label-actions" onPointerDown={event => event.stopPropagation()}>
                    <button type="button" className="floor-plan__venue-label-btn floor-plan__venue-label-btn--confirm" onClick={() => { onUpdateVenueElement?.(element.id, { label: venueLabelDraft }); setEditingVenueId(null); }} title="確認" aria-label="確認修改名稱">✓</button>
                    <button type="button" className="floor-plan__venue-label-btn floor-plan__venue-label-btn--cancel" onClick={() => setEditingVenueId(null)} title="取消" aria-label="取消修改名稱">✕</button>
                  </div>
                )}
              </div>

              {/* ── Rotation badge ── */}
              {isRotating && (
                <div className="floor-plan__venue-rotation-badge" aria-live="polite">
                  {Math.round(displayRotation)}°
                </div>
              )}

              {/* ── Size badge while resizing ── */}
              {isResizing && (
                <div className="floor-plan__venue-size-badge" aria-live="polite">
                  {Math.round(displayW)}×{Math.round(displayH)}
                </div>
              )}

              {/* ── Rotate handle ── */}
              {!element.locked && (
                <div
                  className="floor-plan__venue-rotate-handle"
                  onPointerDown={event => handleVenueRotateStart(event, element)}
                  onPointerMove={handleVenueRotateMove}
                  onPointerUp={handleVenueRotateUp}
                  onPointerCancel={handleVenueRotateUp}
                  title="拖曳旋轉（按住 Shift 吸附 15°）"
                  aria-label="旋轉場地元素"
                >
                  <span className="floor-plan__venue-rotate-line" aria-hidden="true" />
                  <span className="floor-plan__venue-rotate-icon" aria-hidden="true">↻</span>
                </div>
              )}

              {/* ── Resize handles (4 corners) ── */}
              {!element.locked && ['nw', 'ne', 'sw', 'se'].map(corner => (
                <div
                  key={corner}
                  className={`floor-plan__venue-resize-handle floor-plan__venue-resize-handle--${corner}`}
                  onPointerDown={event => handleVenueResizeStart(event, element, corner)}
                  onPointerMove={handleVenueResizeMove}
                  onPointerUp={handleVenueResizeUp}
                  onPointerCancel={handleVenueResizeUp}
                  title="拖曳調整大小"
                  aria-label={`從${corner}角調整大小`}
                />
              ))}

              <div className="floor-plan__venue-actions" onPointerDown={event => event.stopPropagation()}>
                <button type="button" onClick={() => onUpdateVenueElement?.(element.id, { locked: !element.locked })}>
                  {element.locked ? '解鎖' : '鎖定'}
                </button>
                <button type="button" onClick={() => onDuplicateVenueElement?.(element.id)} disabled={!onDuplicateVenueElement}>
                  複製
                </button>
                {(element.rotation ?? 0) !== 0 && (
                  <button type="button" onClick={() => onUpdateVenueElement?.(element.id, { rotation: 0 })} disabled={element.locked}>
                    重置
                  </button>
                )}
                <button type="button" onClick={() => onRemoveVenueElement?.(element.id)} disabled={element.locked || !onRemoveVenueElement}>
                  刪除
                </button>
              </div>
              </div>
            );
          })}

          {/* ── Smart guide lines SVG overlay ── */}
          {(guides.h.length > 0 || guides.v.length > 0) && (
            <svg
              className="floor-plan__guide-overlay"
              width={canvasWidth}
              height={canvasHeight}
              aria-hidden="true"
            >
              {guides.h.map((y, i) => (
                <line
                  key={`h-${i}-${y}`}
                  x1={0} y1={y} x2={canvasWidth} y2={y}
                  className="floor-plan__guide-line"
                />
              ))}
              {guides.v.map((x, i) => (
                <line
                  key={`v-${i}-${x}`}
                  x1={x} y1={0} x2={x} y2={canvasHeight}
                  className="floor-plan__guide-line"
                />
              ))}
            </svg>
          )}

          {/* ── Multi-select tip ── */}
          {(selectedTableCount > 0 || selectedVenueElementCount > 0) && (
            <div className="floor-plan__select-tip">
              已選 {selectedTableCount + selectedVenueElementCount} 個項目｜可使用對齊功能
            </div>
          )}

          {/* ── Tables ── */}
          {tables.map((table, index) => {
            const liveForTable = getLivePosForTable(table.id);
            const isDragging   = !!liveForTable;
            const isSelected   = selectedTableIds.has(table.id);
            const pos          = liveForTable ?? getPos(table, index);

            return (
              <div
                key={table.id}
                data-table-id={table.id}
                className={[
                  'floor-plan__table-wrapper',
                  isDragging ? 'floor-plan__table-wrapper--dragging' : '',
                  isSelected ? 'floor-plan__table-wrapper--selected' : '',
                  tablesLocked ? 'floor-plan__table-wrapper--locked' : '',
                ].filter(Boolean).join(' ')}
                style={{
                  left: pos.x,
                  top: pos.y,
                  position: 'absolute',
                  zIndex: getLayerZIndex(CANVAS_LAYER_TABLE, table.id, { active: isDragging }),
                }}
                onPointerDownCapture={(event) => handleTableWrapperPointerDown(event, table.id)}
                onClickCapture={handleTableWrapperClickCapture}
              >
                {/* Drag handle — sits above the table diagram */}
                <div
                  className="floor-plan__drag-handle"
                  onPointerDown={(e) => {
                    if (e.target.closest('.floor-plan__rename-input, .floor-plan__drag-label')) return;
                    if (tablesLocked) {
                      e.stopPropagation();
                      e.preventDefault();
                      return;
                    }
                    handleTableDragStart(e, table.id, index);
                  }}
                  onPointerMove={handleTableDragMove}
                  onPointerUp={handleTableDragEnd}
                  onPointerCancel={handleTableDragEnd}
                  title={tablesLocked ? '桌子位置已鎖定' : '拖曳桌名列移動此桌'}
                  aria-label={tablesLocked ? `${table.label} 位置已鎖定` : `移動 ${table.label}`}
                >
                  <span className="floor-plan__drag-icon" style={{ flexShrink: 0 }}>
                    {tablesLocked ? '鎖' : '拖'}
                  </span>
                  {renamingTableId === table.id ? (
                    <input
                      ref={renameInputRef}
                      className="floor-plan__rename-input"
                      value={renameDraft}
                      onChange={e => setRenameDraft(e.target.value)}
                      onBlur={() => commitRename(table.id)}
                      onKeyDown={e => handleRenameKeyDown(e, table.id, table)}
                      onPointerDown={e => e.stopPropagation()}
                      maxLength={16}
                      aria-label="重新命名桌次"
                    />
                  ) : (
                    <span
                      className="floor-plan__drag-label floor-plan__drag-label--editable"
                      onClick={e => {
                        // Let modifier-key clicks bubble up to the wrapper's multi-select handler
                        if (e.shiftKey || e.ctrlKey || e.metaKey) return;
                        startRename(e, table);
                      }}
                      onPointerDown={e => e.stopPropagation()}
                      title="點擊改名"
                    >
                      {table.label}
                      <span className="floor-plan__edit-hint">改</span>
                    </span>
                  )}
                </div>

                {/* The circular table diagram */}
                <TableZone
                  table={table}
                  guests={guests}
                  lockedAssignments={lockedAssignments}
                  onMoveOut={onMoveOut}
                  onRename={onRename}
                  onRemove={onRemove}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onUpdateTableSettings={onUpdateTableSettings}
                  tableLocked={tablesLocked}
                  tableLockVersion={tableLockVersion}
                  isDraggingGuest={isDraggingGuest}
                />
              </div>
            );
          })}
          </div>

          {selectionRect && (
            <div
              className="floor-plan__selection-box"
              style={selectionRect}
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    </div>
  );
}




function buildFloorPlanLayerItems({ tables, venueElements, canvasLayerOrder }) {
  const tableById = new Map((tables ?? []).map((table, index) => [table.id, { table, index }]));
  const venueElementById = new Map((venueElements ?? []).map((element, index) => [element.id, { element, index }]));

  return normalizeCanvasLayerOrder(canvasLayerOrder, tables, venueElements)
    .map(ref => {
      if (ref.kind === CANVAS_LAYER_TABLE) {
        const record = tableById.get(ref.id);
        if (!record) return null;
        return {
          ref,
          label: String(record.table.label ?? '').trim() || `桌次 ${record.index + 1}`,
        };
      }

      const record = venueElementById.get(ref.id);
      if (!record) return null;
      return {
        ref,
        label: String(record.element.label ?? '').trim() || `場地物件 ${record.index + 1}`,
      };
    })
    .filter(Boolean);
}

function clampVenueElementPosition(element, canvasWidth, canvasHeight) {
  const maxX = Math.max(0, canvasWidth - (element.width ?? 160));
  const maxY = Math.max(0, canvasHeight - (element.height ?? 64));
  return {
    x: Math.min(maxX, Math.max(0, Math.round(element.x ?? 0))),
    y: Math.min(maxY, Math.max(0, Math.round(element.y ?? 0))),
  };
}

function clampVenueElementX(element, x, canvasWidth) {
  const maxX = Math.max(0, canvasWidth - (element.width ?? 160));
  return Math.min(maxX, Math.max(0, Math.round(x ?? 0)));
}

function clampVenueElementY(element, y, canvasHeight) {
  const maxY = Math.max(0, canvasHeight - (element.height ?? 64));
  return Math.min(maxY, Math.max(0, Math.round(y ?? 0)));
}

function clampTableX(x, canvasWidth) {
  return Math.min(
    Math.max(0, canvasWidth - TABLE_BOUNDS_WIDTH),
    Math.max(0, Math.round(x ?? 0)),
  );
}
