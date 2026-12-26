export default function FloorPlanToolbar({
  mobileWorkspace,
  mobileControlsOpen,
  onToggleMobileControls,
  zoom,
  zoomIn,
  zoomOut,
  resetView,
  fitAllToView,
  snapEnabled,
  onToggleSnap,
  gridSize,
  onCycleGridSize,
  guidesEnabled,
  onToggleGuides,
  canAlignSelectedItems,
  canCenterSelectedItems,
  onAlignSelectedItems,
  onCenterSelectedItems,
  tablesLocked,
  onToggleTablesLocked,
  selectedSingleTable,
  selectedSingleTablePos,
  onUpdatePosition,
  selectedRotatableTable,
  selectedTableRotation,
  onRotateSelectedTable,
  onResetSelectedTableRotation,
}) {
  return (
    <div
      className={`floor-plan__controls floor-plan__control-panel${mobileControlsOpen ? ' floor-plan__control-panel--expanded' : ''}`}
      aria-label="場地視圖控制"
    >
      <button
        className="floor-plan__controls-toggle"
        type="button"
        onClick={onToggleMobileControls}
        aria-expanded={mobileControlsOpen}
        aria-controls="floor-plan-advanced-controls"
      >
        {mobileControlsOpen ? '收合控制' : `畫布控制 ${Math.round(zoom * 100)}%`}
      </button>
      <div
        id="floor-plan-advanced-controls"
        className="floor-plan__advanced-controls"
        hidden={mobileWorkspace && !mobileControlsOpen}
      >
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
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={resetView}
            title="回到預設視角（65%）"
            aria-label="回到預設視角（65%）"
          >預設</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={fitAllToView}
            title="自動縮放至所有桌子可見"
            aria-label="全景適應"
          >全景</button>
        </div>

        <div className="floor-plan__control-group" aria-label="吸附與輔助線">
          <span className="floor-plan__control-label">排列</span>
          <button
            className={`floor-plan__ctrl-btn floor-plan__ctrl-btn--wide${snapEnabled ? ' floor-plan__ctrl-btn--active' : ''}`}
            onClick={onToggleSnap}
            title={snapEnabled ? '停用格線吸附 — 桌子可自由放置' : '啟用格線吸附 — 桌子對齊方格'}
            aria-label={snapEnabled ? '停用格線吸附' : '啟用格線吸附'}
            aria-pressed={snapEnabled}
          >格線</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={onCycleGridSize}
            title={`切換格線密度 — 目前 ${gridSize}px`}
            aria-label={`格線大小 ${gridSize}px`}
          >{gridSize}</button>
          <button
            className={`floor-plan__ctrl-btn floor-plan__ctrl-btn--wide${guidesEnabled ? ' floor-plan__ctrl-btn--active' : ''}`}
            onClick={onToggleGuides}
            title={guidesEnabled ? '停用智慧輔助線 — 不再顯示對齊參考線' : '啟用智慧輔助線 — 移動桌子時顯示對齊參考線'}
            aria-label={guidesEnabled ? '停用智慧輔助線' : '啟用智慧輔助線'}
            aria-pressed={guidesEnabled}
          >輔助</button>
        </div>

        <div className="floor-plan__control-group" aria-label="選取桌子對齊">
          <span className="floor-plan__control-label">對齊</span>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={() => onAlignSelectedItems('y')}
            disabled={!canAlignSelectedItems}
            title={canAlignSelectedItems ? '水平對齊 — 選取的桌子或物件排成一橫排' : '請先選取至少兩個未鎖定桌子或物件'}
            aria-label="水平對齊選取桌子或物件"
          >水平</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={() => onAlignSelectedItems('x')}
            disabled={!canAlignSelectedItems}
            title={canAlignSelectedItems ? '垂直對齊 — 選取的桌子或物件排成一直排' : '請先選取至少兩個未鎖定桌子或物件'}
            aria-label="垂直對齊選取桌子或物件"
          >垂直</button>
          <button
            className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
            onClick={onCenterSelectedItems}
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

        {selectedSingleTable && selectedSingleTablePos && (
          <div className="floor-plan__control-group" aria-label="精確定位">
            <span className="floor-plan__control-label">座標</span>
            <div className="floor-plan__pos-inputs">
              <label className="floor-plan__pos-field">
                <span>X</span>
                <input
                  type="number"
                  className="floor-plan__pos-input"
                  value={Math.round(selectedSingleTablePos.x)}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val)) onUpdatePosition(selectedSingleTable.id, { ...selectedSingleTablePos, x: Math.max(0, val) });
                  }}
                  min={0}
                  step={gridSize}
                  aria-label={`${selectedSingleTable.label ?? ''} X 座標`}
                />
              </label>
              <label className="floor-plan__pos-field">
                <span>Y</span>
                <input
                  type="number"
                  className="floor-plan__pos-input"
                  value={Math.round(selectedSingleTablePos.y)}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val)) onUpdatePosition(selectedSingleTable.id, { ...selectedSingleTablePos, y: Math.max(0, val) });
                  }}
                  min={0}
                  step={gridSize}
                  aria-label={`${selectedSingleTable.label ?? ''} Y 座標`}
                />
              </label>
            </div>
          </div>
        )}

        {selectedRotatableTable && (
          <div className="floor-plan__control-group" aria-label="桌子方向">
            <span className="floor-plan__control-label">方向</span>
            <button
              className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
              type="button"
              onClick={() => onRotateSelectedTable(-15)}
              title={`逆時針旋轉 ${selectedRotatableTable.label} 15 度`}
              aria-label={`逆時針旋轉 ${selectedRotatableTable.label} 15 度`}
            >-15</button>
            <button
              className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
              type="button"
              onClick={() => onRotateSelectedTable(15)}
              title={`順時針旋轉 ${selectedRotatableTable.label} 15 度`}
              aria-label={`順時針旋轉 ${selectedRotatableTable.label} 15 度`}
            >+15</button>
            <button
              className="floor-plan__ctrl-btn floor-plan__ctrl-btn--wide"
              type="button"
              onClick={onResetSelectedTableRotation}
              disabled={selectedTableRotation === 0}
              title={`重置 ${selectedRotatableTable.label} 方向`}
              aria-label={`重置 ${selectedRotatableTable.label} 方向`}
            >重置</button>
            <span className="floor-plan__rotation-value" aria-label={`目前方向 ${selectedTableRotation} 度`}>
              {selectedTableRotation}°
            </span>
          </div>
        )}

        <span className="floor-plan__zoom-label">{Math.round(zoom * 100)}%</span>
      </div>
    </div>
  );
}
