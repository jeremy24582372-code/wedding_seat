import MobileVenueLabelPopover from './MobileVenueLabelPopover';
import {
  MAX_VENUE_LABEL_FONT_SIZE,
  MIN_VENUE_LABEL_FONT_SIZE,
  normalizeVenueLabelFontSize,
} from '../utils/constants';
import { CANVAS_LAYER_VENUE } from '../utils/canvasLayerOrder';
import {
  MAX_VENUE_CUSTOM_SHAPE_POINTS,
  resolveVenueCustomShape,
  toVenueCustomShapeSvgPoints,
} from '../utils/venueCustomShape';

export default function FloorPlanVenueElement({
  element,
  mobileWorkspace,
  isVenueSelected,
  getLayerZIndex,
  venue,
  onUpdateVenueElement,
  onDuplicateVenueElement,
  onRemoveVenueElement,
}) {
  const {
    venueDrag,
    venueResize,
    venueRotate,
    editingVenueId,
    venueLabelDraft,
    setVenueLabelDraft,
    venueLabelFontSizeDraft,
    setVenueLabelFontSizeDraft,
    venueLabelInputRef,
    venueLabelAnchorElement,
    editingVenueShapeId,
    selectedVenueShapePoint,
    venueShapePreview,
    handleVenuePointerDown,
    handleVenuePointerMove,
    handleVenuePointerUp,
    handleVenuePointerCancel,
    handleVenueResizeStart,
    handleVenueResizeMove,
    handleVenueResizeUp,
    handleVenueResizeCancel,
    handleVenueRotateStart,
    handleVenueRotateMove,
    handleVenueRotateUp,
    handleVenueRotateCancel,
    handleVenueShapeEditToggle,
    handleVenueShapePointerDown,
    handleVenueShapePointerMove,
    handleVenueShapePointerUp,
    handleVenueShapePointerCancel,
    handleVenueShapePointPointerDown,
    handleVenueShapePointPointerMove,
    handleVenueShapeDoubleClick,
    handleVenueShapeEditorKeyDown,
    startVenueLabelEdit,
    commitVenueLabelEdit,
    cancelVenueLabelEdit,
    handleVenueLabelEditorKeyDown,
  } = venue;

  const liveVenuePosition = venueDrag?.id === element.id
    ? { x: venueDrag.currentX ?? element.x, y: venueDrag.currentY ?? element.y }
    : null;
  const liveResizeSize = venueResize?.id === element.id
    ? {
      width: venueResize.currentWidth ?? element.width,
      height: venueResize.currentHeight ?? element.height,
      x: venueResize.currentX ?? element.x,
      y: venueResize.currentY ?? element.y,
    }
    : null;
  const liveRotation = venueRotate?.id === element.id ? venueRotate.currentRotation : null;

  const displayX = liveResizeSize?.x ?? liveVenuePosition?.x ?? element.x;
  const displayY = liveResizeSize?.y ?? liveVenuePosition?.y ?? element.y;
  const displayW = liveResizeSize?.width ?? element.width;
  const displayH = liveResizeSize?.height ?? element.height;
  const displayRotation = liveRotation ?? element.rotation ?? 0;
  const isResizing = venueResize?.id === element.id;
  const isRotating = venueRotate?.id === element.id;
  const isVenueEditing = editingVenueId === element.id;
  const isVenueActive = venueDrag?.id === element.id || isResizing || isRotating || isVenueEditing;
  const committedLabelFontSize = normalizeVenueLabelFontSize(element.labelFontSize);
  const displayLabelFontSize = isVenueEditing
    ? normalizeVenueLabelFontSize(venueLabelFontSizeDraft, committedLabelFontSize)
    : committedLabelFontSize;
  const venueLabelText = String(
    isVenueEditing && mobileWorkspace ? venueLabelDraft : (element.label ?? '')
  ).trim();
  const isVenueLabelEmpty = venueLabelText.length === 0;
  const venueLabelControlLabel = isVenueLabelEmpty ? '未命名場地物件' : venueLabelText;
  const venueLabelActionLabel = mobileWorkspace && !isVenueSelected
    ? '選取 ' + venueLabelControlLabel
    : '編輯 ' + venueLabelControlLabel + ' 標題';
  const venueCustomShape = element.type === 'custom-shape'
    ? venueShapePreview?.elementId === element.id
      ? venueShapePreview.shape
      : resolveVenueCustomShape(element.customShape)
    : null;
  const isVenueShapeEditing = Boolean(venueCustomShape && editingVenueShapeId === element.id && !element.locked);
  const venueCustomShapePoints = venueCustomShape?.points ?? [];

  return (
    <div
      data-venue-element-id={element.id}
      className={[
        'floor-plan__venue-element',
        'floor-plan__venue-element--' + (element.type ?? 'custom'),
        element.locked ? 'floor-plan__venue-element--locked' : '',
        venueDrag?.id === element.id ? 'floor-plan__venue-element--dragging' : '',
        isResizing ? 'floor-plan__venue-element--resizing' : '',
        isRotating ? 'floor-plan__venue-element--rotating' : '',
        isVenueSelected ? 'floor-plan__venue-element--selected' : '',
        isVenueEditing ? 'floor-plan__venue-element--editing' : '',
        isVenueShapeEditing ? 'floor-plan__venue-element--shape-editing' : '',
      ].filter(Boolean).join(' ')}
      style={{
        left: displayX,
        top: displayY,
        width: displayW,
        height: displayH,
        transform: displayRotation ? `rotate(${displayRotation}deg)` : undefined,
        transformOrigin: 'center center',
        zIndex: getLayerZIndex(CANVAS_LAYER_VENUE, element.id, { active: isVenueActive || isVenueShapeEditing }),
        '--venue-label-font-size': `${displayLabelFontSize}px`,
      }}
      onPointerDown={event => handleVenuePointerDown(event, element)}
      onPointerMove={handleVenuePointerMove}
      onPointerUp={handleVenuePointerUp}
      onPointerCancel={handleVenuePointerCancel}
      onKeyDown={event => handleVenueShapeEditorKeyDown(event, element)}
      tabIndex={isVenueShapeEditing ? 0 : undefined}
      data-custom-shape-editing={isVenueShapeEditing ? 'true' : undefined}
      title={element.locked ? '場地元素已鎖定' : '拖曳移動場地元素'}
    >
      {venueCustomShape && (
        <svg
          className={[
            'floor-plan__venue-custom-shape',
            isVenueShapeEditing ? 'floor-plan__venue-custom-shape--editing' : '',
          ].filter(Boolean).join(' ')}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
          onPointerDown={isVenueShapeEditing ? event => handleVenueShapePointerDown(event, element) : undefined}
          onPointerMove={isVenueShapeEditing ? event => handleVenueShapePointerMove(event, element) : undefined}
          onPointerUp={handleVenueShapePointerUp}
          onPointerCancel={handleVenueShapePointerCancel}
          onDoubleClick={event => handleVenueShapeDoubleClick(event, element)}
        >
          <polygon points={toVenueCustomShapeSvgPoints(venueCustomShapePoints)} />
          {isVenueShapeEditing && (
            <polygon
              className="floor-plan__venue-custom-shape-editor-path"
              points={toVenueCustomShapeSvgPoints(venueCustomShapePoints)}
            />
          )}
          {isVenueShapeEditing && venueCustomShapePoints.map((point, index) => (
            <circle
              key={'venue-shape-point-' + index}
              className={[
                'floor-plan__venue-custom-shape-point',
                selectedVenueShapePoint === index ? 'floor-plan__venue-custom-shape-point--selected' : '',
              ].filter(Boolean).join(' ')}
              cx={point.x}
              cy={point.y}
              r="3.6"
              data-custom-shape-point={String(index)}
              onPointerDown={event => handleVenueShapePointPointerDown(event, element, index)}
              onPointerMove={event => handleVenueShapePointPointerMove(event, element, index)}
              onPointerUp={handleVenueShapePointerUp}
              onPointerCancel={handleVenueShapePointerCancel}
            />
          ))}
        </svg>
      )}

      {isVenueEditing && mobileWorkspace && (
        <MobileVenueLabelPopover
          anchorElement={venueLabelAnchorElement}
          inputRef={venueLabelInputRef}
          name={venueLabelDraft}
          fontSize={venueLabelFontSizeDraft}
          minFontSize={MIN_VENUE_LABEL_FONT_SIZE}
          maxFontSize={MAX_VENUE_LABEL_FONT_SIZE}
          onNameChange={setVenueLabelDraft}
          onFontSizeChange={value => setVenueLabelFontSizeDraft(normalizeVenueLabelFontSize(value))}
          onSave={() => commitVenueLabelEdit(element)}
          onCancel={() => cancelVenueLabelEdit(element)}
        />
      )}

      {isVenueEditing && !mobileWorkspace && (
        <div
          className="floor-plan__venue-label-editor"
          onPointerDown={event => event.stopPropagation()}
          onKeyDown={event => handleVenueLabelEditorKeyDown(event, element)}
        >
          <label className="floor-plan__venue-editor-field">
            <span>標題</span>
            <input
              ref={venueLabelInputRef}
              className="floor-plan__venue-editor-input"
              value={venueLabelDraft}
              onChange={event => setVenueLabelDraft(event.target.value)}
              maxLength={24}
              aria-label="場地物件標題"
            />
          </label>
          <label className="floor-plan__venue-font-control">
            <span>文字大小</span>
            <input
              className="floor-plan__venue-font-range"
              type="range"
              min={MIN_VENUE_LABEL_FONT_SIZE}
              max={MAX_VENUE_LABEL_FONT_SIZE}
              step="1"
              value={venueLabelFontSizeDraft}
              onChange={event => setVenueLabelFontSizeDraft(normalizeVenueLabelFontSize(event.target.value))}
              aria-label="場地物件標題文字大小"
            />
            <input
              className="floor-plan__venue-font-number"
              type="number"
              min={MIN_VENUE_LABEL_FONT_SIZE}
              max={MAX_VENUE_LABEL_FONT_SIZE}
              step="1"
              value={venueLabelFontSizeDraft}
              onChange={event => setVenueLabelFontSizeDraft(normalizeVenueLabelFontSize(event.target.value))}
              aria-label="場地物件標題文字大小數值"
            />
          </label>
          <div className="floor-plan__venue-label-actions" aria-label="標題編輯操作">
            <button type="button" className="floor-plan__venue-label-btn floor-plan__venue-label-btn--confirm" onClick={() => commitVenueLabelEdit(element)} title="確認" aria-label="確認修改名稱">✓</button>
            <button type="button" className="floor-plan__venue-label-btn floor-plan__venue-label-btn--cancel" onClick={() => cancelVenueLabelEdit(element)} title="取消" aria-label="取消修改名稱">✕</button>
          </div>
        </div>
      )}

      <div className={`floor-plan__venue-label-wrap${isVenueEditing ? ' floor-plan__venue-label-wrap--editing' : ''}`}>
        <button
          type="button"
          className={[
            'floor-plan__venue-label',
            isVenueLabelEmpty ? 'floor-plan__venue-label--empty' : '',
          ].filter(Boolean).join(' ')}
          disabled={element.locked}
          onPointerDown={event => event.stopPropagation()}
          onClick={event => startVenueLabelEdit(event, element, isVenueSelected)}
          title={element.locked
            ? '場地元素已鎖定'
            : mobileWorkspace && !isVenueSelected ? '點擊選取物件' : '點擊編輯標題'}
          aria-label={element.locked ? `${venueLabelControlLabel} 已鎖定` : venueLabelActionLabel}
        >
          {venueLabelText}
        </button>
      </div>

      {isRotating && (
        <div className="floor-plan__venue-rotation-badge" aria-live="polite">
          {Math.round(displayRotation)}°
        </div>
      )}

      {isResizing && (
        <div className="floor-plan__venue-size-badge" aria-live="polite">
          {Math.round(displayW)}×{Math.round(displayH)}
        </div>
      )}

      {isVenueShapeEditing && (
        <div className="floor-plan__venue-custom-shape-help" aria-live="polite">
          拖曳形狀移動；拖曳角點調整；雙擊新增點；Delete 刪除選取點（{venueCustomShapePoints.length}/{MAX_VENUE_CUSTOM_SHAPE_POINTS}）
        </div>
      )}

      {!element.locked && (
        <div
          className="floor-plan__venue-rotate-handle"
          onPointerDown={event => handleVenueRotateStart(event, element)}
          onPointerMove={handleVenueRotateMove}
          onPointerUp={handleVenueRotateUp}
          onPointerCancel={handleVenueRotateCancel}
          title="拖曳旋轉（按住 Shift 吸附 15°）"
          aria-label="旋轉場地元素"
        >
          <span className="floor-plan__venue-rotate-line" aria-hidden="true" />
          <span className="floor-plan__venue-rotate-icon" aria-hidden="true">↻</span>
        </div>
      )}

      {!element.locked && ['nw', 'ne', 'sw', 'se'].map(corner => (
        <div
          key={corner}
          className={`floor-plan__venue-resize-handle floor-plan__venue-resize-handle--${corner}`}
          onPointerDown={event => handleVenueResizeStart(event, element, corner)}
          onPointerMove={handleVenueResizeMove}
          onPointerUp={handleVenueResizeUp}
          onPointerCancel={handleVenueResizeCancel}
          title="拖曳調整大小"
          aria-label={`從${corner}角調整大小`}
        />
      ))}

      <div className="floor-plan__venue-actions" onPointerDown={event => event.stopPropagation()}>
        <button type="button" onClick={() => onUpdateVenueElement?.(element.id, { locked: !element.locked })}>
          {element.locked ? '解鎖' : '鎖定'}
        </button>
        {element.type === 'custom-shape' && (
          <button
            type="button"
            onClick={event => handleVenueShapeEditToggle(event, element)}
            disabled={element.locked}
            aria-pressed={isVenueShapeEditing}
          >
            {isVenueShapeEditing ? '完成' : '編輯'}
          </button>
        )}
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
}
