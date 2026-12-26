import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import TableZone from './TableZone';
import FloorPlanToolbar from './FloorPlanToolbar';
import FloorPlanLayerPanel from './FloorPlanLayerPanel';
import FloorPlanVenueElement from './FloorPlanVenueElement';
import './FloorPlan.css';
import {
  DEFAULT_CANVAS_WIDTH,
  DEFAULT_CANVAS_HEIGHT,
  defaultTablePosition,
  isRotatableTableType,
  normalizeTableRotation,
} from '../utils/constants';
import { useFloorPlanSelection } from '../hooks/useFloorPlanSelection';
import { useFloorPlanTableDrag } from '../hooks/useFloorPlanTableDrag';
import { useFloorPlanViewport } from '../hooks/useFloorPlanViewport';
import { useVenueElementInteractions } from '../hooks/useVenueElementInteractions';
import {
  CANVAS_LAYER_TABLE,
  canvasLayerKey,
  normalizeCanvasLayerOrder,
} from '../utils/canvasLayerOrder';
import {
  canUseMobileSeatEditing,
  MOBILE_FLOOR_PLAN_EDIT_ZOOM,
} from '../utils/floorPlanTouch';
import { getRotatedBox } from '../utils/floorPlanFit';
import { buildGuestByIdMap } from '../utils/tablePerf';

const GRID_SIZES = [20, 40, 60, 80];
const TABLE_BOUNDS_WIDTH = 280;
// Below this zoom a table is smaller than a touch target: the canvas is a map only.
const OVERVIEW_ZOOM = 0.3;
// Only used before a table card has been measured.
const TABLE_CARD_FALLBACK = { width: TABLE_BOUNDS_WIDTH, height: 380 };

function centreOnTarget(viewport, { tableId, guestId }) {
  if (!viewport) return;
  const table = `[data-table-id="${CSS.escape(tableId)}"]`;
  const tableNode = viewport.querySelector(`.floor-plan__table-wrapper${table}`);
  const seat = guestId
    ? [...viewport.querySelectorAll(`.table-zone__seat${table}`)]
      .find(node => node.classList.contains('table-zone__seat--found'))
    : null;
  const target = seat ?? tableNode?.querySelector('.table-zone__diagram');
  if (!target) return;

  const view = viewport.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  viewport.scrollTo({
    left: viewport.scrollLeft + box.left + box.width / 2 - (view.left + view.width / 2),
    top: viewport.scrollTop + box.top + box.height / 2 - (view.top + view.height / 2),
  });
  // On wide screens the canvas is taller than the window and the page scrolls instead.
  target.scrollIntoView({ block: 'center', inline: 'nearest' });
  if (seat?.tabIndex === 0) seat.focus({ preventScroll: true });
}

function isAdditiveSelectionEvent(event) {
  return event.shiftKey || event.ctrlKey || event.metaKey;
}

/**
 * FloorPlan — A large, scrollable canvas where tables and venue elements can be freely positioned.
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
  mobileWorkspace = false,
  onSelectionChange = () => {},
  locateRequest = null,
  onOpenSeatMenu,
}) {
  const canvasWidth = floorPlanSettings.canvasWidth ?? DEFAULT_CANVAS_WIDTH;
  const canvasHeight = floorPlanSettings.canvasHeight ?? DEFAULT_CANVAS_HEIGHT;

  const [renamingTableId, setRenamingTableId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const renameInputRef = useRef(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [layerOpen, setLayerOpen] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [tableRotate, setTableRotate] = useState(null);
  const [selectedVenueElementIds, setSelectedVenueElementIds] = useState(() => new Set());
  const [draggedLayerIndex, setDraggedLayerIndex] = useState(null);
  const [dragOverLayerIndex, setDragOverLayerIndex] = useState(null);

  const toggleHelpPanel = () => {
    setLayerOpen(false);
    setMobileControlsOpen(false);
    setHelpOpen(open => !open);
  };
  const toggleLayerPanel = () => {
    setHelpOpen(false);
    setMobileControlsOpen(false);
    setLayerOpen(open => !open);
  };
  const toggleMobileControls = () => {
    setHelpOpen(false);
    setLayerOpen(false);
    setMobileControlsOpen(open => !open);
  };

  const getPos = useCallback((table, index) => (
    table ? positions?.[table.id] ?? defaultTablePosition(index) : defaultTablePosition(index)
  ), [positions]);

  const cancelCanvasInteractionRef = useRef(() => {});
  const handleTouchGestureStart = useCallback(() => cancelCanvasInteractionRef.current(), []);

  const {
    viewportRef,
    zoom,
    zoomIn,
    zoomOut,
    resetView,
    fitToView,
    fitInset,
    zoomTo,
    touchGestureHandlers,
  } = useFloorPlanViewport({
    zoom: floorPlanSettings.zoom,
    onZoomChange: zoomValue => onFloorPlanSettingsChange(current => ({
      ...current,
      zoom: zoomValue,
    })),
    onTouchGestureStart: handleTouchGestureStart,
  });

  const guestById = useMemo(() => buildGuestByIdMap(guests), [guests]);
  const mobileSeatEditingEnabled = !mobileWorkspace || canUseMobileSeatEditing(zoom);

  // Search results and conflict links: zoom in far enough to read the seat, then centre it.
  const handledLocateRef = useRef(null);
  useEffect(() => {
    if (!locateRequest?.tableId || handledLocateRef.current === locateRequest.nonce) return;
    if (zoom < MOBILE_FLOOR_PLAN_EDIT_ZOOM) {
      zoomTo(MOBILE_FLOOR_PLAN_EDIT_ZOOM);
      return;
    }
    handledLocateRef.current = locateRequest.nonce;
    requestAnimationFrame(() => centreOnTarget(viewportRef.current, locateRequest));
  }, [locateRequest, viewportRef, zoom, zoomTo]);

  const locatedTable = tables.find(table => table.id === locateRequest?.tableId) ?? null;
  const locatedSeat = locatedTable?.guestIds?.indexOf(locateRequest?.guestId) ?? -1;
  const locatedGuest = locatedSeat >= 0 ? guestById.get(locateRequest.guestId) ?? null : null;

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

  useEffect(() => {
    onSelectionChange({
      tableIds: tables.filter(table => selectedTableIds.has(table.id)).map(table => table.id).sort(),
      venueElementIds: venueElements.filter(element => selectedVenueElementIds.has(element.id)).map(element => element.id).sort(),
    });
  }, [onSelectionChange, selectedTableIds, selectedVenueElementIds, tables, venueElements]);

  const selectTableFromPointer = useCallback((event, tableId) => {
    if (!isAdditiveSelectionEvent(event)) {
      setSelectedVenueElementIds(new Set());
    }
    selectTableFromPointerBase(event, tableId);
  }, [selectTableFromPointerBase]);

  const ensureTableSelectedFromPointer = useCallback((event, tableId) => {
    if (isAdditiveSelectionEvent(event)) {
      selectTableFromPointer(event, tableId);
      return;
    }
    setSelectedVenueElementIds(new Set());
    if (selectedTableIds.size !== 1 || !selectedTableIds.has(tableId)) {
      selectTableFromPointerBase(event, tableId);
    }
  }, [selectTableFromPointer, selectTableFromPointerBase, selectedTableIds]);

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
    handleTableDragCancel,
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

  const venue = useVenueElementInteractions({
    canvasWidth,
    canvasHeight,
    zoom,
    viewportRef,
    mobileWorkspace,
    selectedVenueElementIds,
    selectVenueElementFromPointer,
    onUpdateVenueElement,
  });

  const handleFloorPlanCanvasPointerDown = useCallback((event) => {
    if (event.pointerType === 'touch') return;
    if (
      event.button === 0 &&
      !isAdditiveSelectionEvent(event) &&
      !event.target.closest('.floor-plan__table-wrapper, .floor-plan__venue-element')
    ) {
      setSelectedVenueElementIds(new Set());
    }
    handleCanvasPointerDown(event);
  }, [handleCanvasPointerDown]);

  const handleFloorPlanCanvasPointerMove = useCallback((event) => {
    if (event.pointerType === 'touch') return;
    handleCanvasPointerMove(event);
  }, [handleCanvasPointerMove]);

  const handleFloorPlanCanvasPointerUp = useCallback((event) => {
    if (event.pointerType === 'touch') return;
    handleCanvasPointerUp(event);
  }, [handleCanvasPointerUp]);

  const getCanvasPointer = useCallback((event) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const scrollLeft = viewportRef.current?.scrollLeft ?? 0;
    const scrollTop = viewportRef.current?.scrollTop ?? 0;
    return {
      x: (event.clientX - rect.left + scrollLeft) / zoom,
      y: (event.clientY - rect.top + scrollTop) / zoom,
    };
  }, [viewportRef, zoom]);

  const getTableDiagramCenter = useCallback((event) => {
    const viewportRect = viewportRef.current?.getBoundingClientRect();
    const diagramRect = event.currentTarget
      .closest('.floor-plan__table-wrapper')
      ?.querySelector('.table-zone__diagram')
      ?.getBoundingClientRect();
    if (!viewportRect || !diagramRect) return null;
    const scrollLeft = viewportRef.current?.scrollLeft ?? 0;
    const scrollTop = viewportRef.current?.scrollTop ?? 0;
    return {
      x: (diagramRect.left - viewportRect.left + scrollLeft + diagramRect.width / 2) / zoom,
      y: (diagramRect.top - viewportRect.top + scrollTop + diagramRect.height / 2) / zoom,
    };
  }, [viewportRef, zoom]);

  // ── Table rotation pointer handlers ───────────────────────────
  const handleTableRotateStart = useCallback((event, table) => {
    if (tablesLocked || !isRotatableTableType(table.type)) return;
    const touchEditIntent = resolveTouchEditIntentFromSelection(event.pointerType, selectedTableIds.has(table.id));
    ensureTableSelectedFromPointer(event, table.id);
    event.stopPropagation();
    event.preventDefault();
    if (touchEditIntent === 'select-only') return;
    event.currentTarget.setPointerCapture?.(event.pointerId);

    const center = getTableDiagramCenter(event);
    const pointer = getCanvasPointer(event);
    if (!center || !pointer) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      return;
    }

    const startRotation = normalizeTableRotation(table.rotation, table.type);
    setTableRotate({
      id: table.id,
      tableType: table.type,
      pointerId: event.pointerId,
      centerX: center.x,
      centerY: center.y,
      startPointerAngle: getPointerAngleDegrees(pointer, center.x, center.y),
      startRotation,
      currentRotation: startRotation,
    });
  }, [ensureTableSelectedFromPointer, getCanvasPointer, getTableDiagramCenter, selectedTableIds, tablesLocked]);

  const handleTableRotateMove = useCallback((event) => {
    if (!tableRotate || tableRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.preventDefault();

    const pointer = getCanvasPointer(event);
    if (!pointer) return;

    const pointerAngle = getPointerAngleDegrees(pointer, tableRotate.centerX, tableRotate.centerY);
    const angleDelta = normalizeAngleDelta(pointerAngle - tableRotate.startPointerAngle);
    let nextRotation = tableRotate.startRotation + angleDelta;
    if (event.shiftKey) {
      nextRotation = Math.round(nextRotation / 15) * 15;
    }
    nextRotation = normalizeTableRotation(nextRotation, tableRotate.tableType);
    setTableRotate(current => {
      if (!current || current.pointerId !== event.pointerId) return current;
      return { ...current, currentRotation: nextRotation };
    });
  }, [getCanvasPointer, tableRotate]);

  const handleTableRotateUp = useCallback((event) => {
    if (!tableRotate || tableRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    const table = tables.find(item => item.id === tableRotate.id);
    const tableType = table?.type ?? tableRotate.tableType;
    const finalRotation = normalizeTableRotation(tableRotate.currentRotation ?? tableRotate.startRotation, tableType);
    const startRotation = normalizeTableRotation(tableRotate.startRotation, tableType);
    if (finalRotation !== startRotation) {
      onUpdateTableSettings?.(tableRotate.id, { rotation: finalRotation });
    }
    setTableRotate(null);
  }, [onUpdateTableSettings, tableRotate, tables]);

  const handleTableRotateCancel = useCallback((event) => {
    if (!tableRotate || tableRotate.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setTableRotate(null);
  }, [tableRotate]);

  const { cancelVenueInteractions } = venue;
  useEffect(() => {
    cancelCanvasInteractionRef.current = () => {
      handleTableDragCancel();
      setTableRotate(null);
      cancelVenueInteractions();
    };
  }, [cancelVenueInteractions, handleTableDragCancel]);

  // ── Selection, alignment & layer ordering ─────────────────────
  const selectedTableCount = tables.reduce((count, table) => count + (selectedTableIds.has(table.id) ? 1 : 0), 0);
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

  const selectedSingleTable = selectedTableCount === 1 && selectedVenueElementCount === 0 && !tablesLocked
    ? tables.find(t => selectedTableIds.has(t.id)) ?? null
    : null;
  const selectedSingleTableIndex = selectedSingleTable ? tables.findIndex(t => t.id === selectedSingleTable.id) : -1;
  const selectedSingleTablePos = selectedSingleTable ? getPos(selectedSingleTable, selectedSingleTableIndex) : null;

  const selectedRotatableTable = selectedSingleTable && isRotatableTableType(selectedSingleTable.type)
    ? selectedSingleTable
    : null;
  const selectedTableRotation = selectedRotatableTable
    ? normalizeTableRotation(selectedRotatableTable.rotation, selectedRotatableTable.type)
    : 0;

  const rotateSelectedTable = useCallback((delta) => {
    if (!selectedRotatableTable) return;
    onUpdateTableSettings?.(selectedRotatableTable.id, {
      rotation: normalizeTableRotation(selectedTableRotation + delta, selectedRotatableTable.type),
    });
  }, [onUpdateTableSettings, selectedRotatableTable, selectedTableRotation]);

  const resetSelectedTableRotation = useCallback(() => {
    if (!selectedRotatableTable) return;
    onUpdateTableSettings?.(selectedRotatableTable.id, { rotation: 0 });
  }, [onUpdateTableSettings, selectedRotatableTable]);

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
        alignX: x => onUpdatePosition(table.id, { ...position, x: clampTableX(x, canvasWidth) }),
        alignY: y => onUpdatePosition(table.id, { ...position, y: Math.max(0, Math.round(y)) }),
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
          alignX: x => onUpdateVenueElement?.(element.id, { x: clampVenueElementX(element, x, canvasWidth) }),
          alignY: y => onUpdateVenueElement?.(element.id, { y: clampVenueElementY(element, y, canvasHeight) }),
        };
      });

    return [...tableItems, ...venueItems];
  }, [canvasHeight, canvasWidth, getPos, onUpdatePosition, onUpdateVenueElement, selectedTableIds, selectedVenueElementIds, tables, tablesLocked, venueElements]);

  const alignSelectedItems = useCallback((axis) => {
    const selectedItems = getSelectedAlignmentItems();
    if (selectedItems.length < 2) return;
    const targetCoordinate = Math.round(
      selectedItems.reduce((sum, { position }) => sum + position[axis], 0) / selectedItems.length,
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
    if (e.key === 'Enter') { e.preventDefault(); commitRename(tableId); }
    if (e.key === 'Escape') { e.preventDefault(); cancelRename(table); }
  }, [commitRename, cancelRename]);

  // Frames every table where it is drawn (moved or not) and every venue element.
  const fitAllToView = () => {
    const viewport = viewportRef.current;
    const cards = new Map(
      Array.from(viewport?.querySelectorAll?.('[data-table-id].floor-plan__table-wrapper') ?? [])
        .map(node => [node.dataset.tableId, node])
    );
    setMobileControlsOpen(false);
    fitToView([
      ...tables.map((table, index) => ({
        ...getPos(table, index),
        width: cards.get(table.id)?.offsetWidth || TABLE_CARD_FALLBACK.width,
        height: cards.get(table.id)?.offsetHeight || TABLE_CARD_FALLBACK.height,
      })),
      ...venueElements.map(element => getRotatedBox({
        x: element.x ?? 0,
        y: element.y ?? 0,
        width: element.width ?? 160,
        height: element.height ?? 64,
        rotation: element.rotation ?? 0,
      })),
    ]);
  };

  return (
    <div className="floor-plan" id="floor-plan">
      {locatedTable ? (
        <p className="floor-plan__locate-status" role="status">
          {locatedGuest
            ? `已定位：${locatedGuest.name}，${locatedTable.label} 第 ${locatedSeat + 1} 座`
            : `已定位：${locatedTable.label}`}
        </p>
      ) : null}

      <FloorPlanToolbar
        mobileWorkspace={mobileWorkspace}
        mobileControlsOpen={mobileControlsOpen}
        onToggleMobileControls={toggleMobileControls}
        zoom={zoom}
        zoomIn={zoomIn}
        zoomOut={zoomOut}
        resetView={resetView}
        fitAllToView={fitAllToView}
        snapEnabled={snapEnabled}
        onToggleSnap={() => setSnapEnabled(s => !s)}
        gridSize={gridSize}
        onCycleGridSize={cycleGridSize}
        guidesEnabled={guidesEnabled}
        onToggleGuides={() => setGuidesEnabled(s => !s)}
        canAlignSelectedItems={canAlignSelectedItems}
        canCenterSelectedItems={canCenterSelectedItems}
        onAlignSelectedItems={alignSelectedItems}
        onCenterSelectedItems={centerSelectedItems}
        tablesLocked={tablesLocked}
        onToggleTablesLocked={onToggleTablesLocked}
        selectedSingleTable={selectedSingleTable}
        selectedSingleTablePos={selectedSingleTablePos}
        onUpdatePosition={onUpdatePosition}
        selectedRotatableTable={selectedRotatableTable}
        selectedTableRotation={selectedTableRotation}
        onRotateSelectedTable={rotateSelectedTable}
        onResetSelectedTableRotation={resetSelectedTableRotation}
      />

      <FloorPlanLayerPanel
        helpOpen={helpOpen}
        layerOpen={layerOpen}
        onToggleHelpPanel={toggleHelpPanel}
        onToggleLayerPanel={toggleLayerPanel}
        onUndo={onUndo}
        onRedo={onRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        snapEnabled={snapEnabled}
        guidesEnabled={guidesEnabled}
        tablesLocked={tablesLocked}
        layerItems={layerItems}
        draggedLayerIndex={draggedLayerIndex}
        dragOverLayerIndex={dragOverLayerIndex}
        onSetDraggedLayerIndex={setDraggedLayerIndex}
        onSetDragOverLayerIndex={setDragOverLayerIndex}
        onReorderCanvasLayer={onReorderCanvasLayer}
        onReorderCanvasLayerToIndex={onReorderCanvasLayerToIndex}
      />

      {/* ── Scrollable / Zoomable Viewport ──────────── */}
      <div
        className="floor-plan__viewport"
        ref={viewportRef}
        style={fitInset ? { marginTop: fitInset.top, marginRight: fitInset.right } : undefined}
        onPointerDownCapture={touchGestureHandlers.handlePointerDownCapture}
        onPointerMoveCapture={touchGestureHandlers.handlePointerMoveCapture}
        onPointerUpCapture={touchGestureHandlers.handlePointerUpCapture}
        onPointerCancelCapture={touchGestureHandlers.handlePointerCancelCapture}
        onPointerDown={handleFloorPlanCanvasPointerDown}
        onPointerMove={handleFloorPlanCanvasPointerMove}
        onPointerUp={handleFloorPlanCanvasPointerUp}
        onPointerCancel={handleFloorPlanCanvasPointerUp}
      >
        <div
          className="floor-plan__canvas-scroll-area"
          style={{
            width: Math.ceil(canvasWidth * zoom),
            height: Math.ceil(canvasHeight * zoom),
          }}
        >
          <div
            className={`floor-plan__canvas${zoom < OVERVIEW_ZOOM ? ' floor-plan__canvas--overview' : ''}`}
            style={{
              width: canvasWidth,
              height: canvasHeight,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
              '--floor-plan-touch-target': `${44 / zoom}px`,
              '--floor-plan-touch-gap': `${8 / zoom}px`,
              '--floor-plan-action-font-size': `${12 / zoom}px`,
              '--floor-plan-input-font-size': `${16 / zoom}px`,
              '--floor-plan-handle-offset': `${-22 / zoom}px`,
              '--floor-plan-rotate-offset': `${-50 / zoom}px`,
              backgroundSize: `${gridSize}px ${gridSize}px, ${gridSize}px ${gridSize}px, ${gridSize}px ${gridSize}px`,
            }}
          >
            <div className="floor-plan__room-label">婚宴廳</div>

            {venueElements.map(element => (
              <FloorPlanVenueElement
                key={element.id}
                element={element}
                mobileWorkspace={mobileWorkspace}
                isVenueSelected={selectedVenueElementIds.has(element.id)}
                getLayerZIndex={getLayerZIndex}
                venue={venue}
                onUpdateVenueElement={onUpdateVenueElement}
                onDuplicateVenueElement={onDuplicateVenueElement}
                onRemoveVenueElement={onRemoveVenueElement}
              />
            ))}

            {(guides.h.length > 0 || guides.v.length > 0) && (
              <svg
                className="floor-plan__guide-overlay"
                width={canvasWidth}
                height={canvasHeight}
                aria-hidden="true"
              >
                {guides.h.map((y, i) => (
                  <line key={`h-${i}-${y}`} x1={0} y1={y} x2={canvasWidth} y2={y} className="floor-plan__guide-line" />
                ))}
                {guides.v.map((x, i) => (
                  <line key={`v-${i}-${x}`} x1={x} y1={0} x2={x} y2={canvasHeight} className="floor-plan__guide-line" />
                ))}
              </svg>
            )}

            {(selectedTableCount > 0 || selectedVenueElementCount > 0) && (
              <div className="floor-plan__select-tip">
                已選 {selectedTableCount + selectedVenueElementCount} 個項目｜可使用對齊功能
              </div>
            )}

            {tables.map((table, index) => {
              const liveForTable = getLivePosForTable(table.id);
              const isDragging = !!liveForTable;
              const isSelected = selectedTableIds.has(table.id);
              const pos = liveForTable ?? getPos(table, index);
              const liveRotation = tableRotate?.id === table.id ? tableRotate.currentRotation : null;
              const tableRotation = normalizeTableRotation(liveRotation ?? table.rotation, table.type);
              const canRotateTable = !tablesLocked && isRotatableTableType(table.type);
              const isRotating = tableRotate?.id === table.id;
              const isTableActive = isDragging || isRotating;
              const displayTable = isRotating ? { ...table, rotation: tableRotation } : table;

              return (
                <div
                  key={table.id}
                  data-table-id={table.id}
                  data-table-rotation={tableRotation}
                  className={[
                    'floor-plan__table-wrapper',
                    isDragging ? 'floor-plan__table-wrapper--dragging' : '',
                    isRotating ? 'floor-plan__table-wrapper--rotating' : '',
                    isSelected ? 'floor-plan__table-wrapper--selected' : '',
                    canRotateTable ? 'floor-plan__table-wrapper--rotatable' : '',
                    tablesLocked ? 'floor-plan__table-wrapper--locked' : '',
                  ].filter(Boolean).join(' ')}
                  style={{
                    left: pos.x,
                    top: pos.y,
                    position: 'absolute',
                    zIndex: getLayerZIndex(CANVAS_LAYER_TABLE, table.id, { active: isTableActive }),
                  }}
                  onPointerDownCapture={(event) => handleTableWrapperPointerDown(event, table.id)}
                  onClickCapture={handleTableWrapperClickCapture}
                >
                  <div
                    className="floor-plan__drag-handle"
                    onPointerDown={(e) => {
                      if (e.target.closest('.floor-plan__rename-input, .floor-plan__drag-label')) return;
                      if (e.pointerType === 'touch' && !isSelected) {
                        ensureTableSelectedFromPointer(e, table.id);
                        e.stopPropagation();
                        e.preventDefault();
                        return;
                      }
                      if (tablesLocked) {
                        e.stopPropagation();
                        e.preventDefault();
                        return;
                      }
                      handleTableDragStart(e, table.id, index);
                    }}
                    onPointerMove={handleTableDragMove}
                    onPointerUp={handleTableDragEnd}
                    onPointerCancel={handleTableDragCancel}
                    title={tablesLocked ? '桌子位置已鎖定' : '拖曳桌名列移動此桌'}
                    aria-label={tablesLocked ? `${table.label} 位置已鎖定` : `移動 ${table.label}`}
                  >
                    <div className="floor-plan__drag-handle-visual">
                      <span className="floor-plan__drag-icon" style={{ flexShrink: 0 }}>
                        {tablesLocked ? '已鎖' : '移動'}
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
                            if (e.shiftKey || e.ctrlKey || e.metaKey) return;
                            startRename(e, table);
                          }}
                          onPointerDown={e => e.stopPropagation()}
                          title="點擊改名"
                        >
                          {table.label}
                          <span className="floor-plan__edit-hint">改名</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <TableZone
                    table={displayTable}
                    guestById={guestById}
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
                    seatInteractionDisabled={!mobileSeatEditingEnabled}
                    onOpenSeatMenu={onOpenSeatMenu}
                    found={table.id === locateRequest?.tableId}
                    foundGuestId={table.id === locateRequest?.tableId ? locateRequest.guestId : null}
                  />

                  {isRotating && (
                    <div className="floor-plan__table-rotation-badge" aria-live="polite">
                      {Math.round(tableRotation)}°
                    </div>
                  )}

                  {canRotateTable && (
                    <button
                      type="button"
                      className="floor-plan__table-rotate-handle"
                      onPointerDown={event => handleTableRotateStart(event, table)}
                      onPointerMove={handleTableRotateMove}
                      onPointerUp={handleTableRotateUp}
                      onPointerCancel={handleTableRotateCancel}
                      title="拖曳旋轉桌子，按住 Shift 吸附 15 度"
                      aria-label={`旋轉 ${table.label}`}
                    >
                      <span className="floor-plan__table-rotate-line" aria-hidden="true" />
                      <span className="floor-plan__table-rotate-icon" aria-hidden="true">↻</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {selectionRect && (
            <div className="floor-plan__selection-box" style={selectionRect} aria-hidden="true" />
          )}
        </div>
      </div>
    </div>
  );
}

function resolveTouchEditIntentFromSelection(pointerType, isSelected) {
  return pointerType === 'touch' && !isSelected ? 'select-only' : 'edit';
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

function getPointerAngleDegrees(point, centerX, centerY) {
  return (Math.atan2(point.y - centerY, point.x - centerX) * 180) / Math.PI;
}

function normalizeAngleDelta(value) {
  return ((value + 540) % 360) - 180;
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
  return Math.min(Math.max(0, canvasWidth - TABLE_BOUNDS_WIDTH), Math.max(0, Math.round(x ?? 0)));
}
