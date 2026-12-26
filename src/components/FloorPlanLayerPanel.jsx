import { CANVAS_LAYER_TABLE, canvasLayerKey } from '../utils/canvasLayerOrder';

export default function FloorPlanLayerPanel({
  helpOpen,
  layerOpen,
  onToggleHelpPanel,
  onToggleLayerPanel,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  snapEnabled,
  guidesEnabled,
  tablesLocked,
  layerItems,
  draggedLayerIndex,
  dragOverLayerIndex,
  onSetDraggedLayerIndex,
  onSetDragOverLayerIndex,
  onReorderCanvasLayer,
  onReorderCanvasLayerToIndex,
}) {

  return (
    <div className="floor-plan__help">
      <div className="floor-plan__help-bar">
        <button
          className="floor-plan__help-trigger"
          type="button"
          onClick={onToggleHelpPanel}
          aria-expanded={helpOpen}
          aria-controls="floor-plan-help-panel"
        >
          {helpOpen ? '收合操作說明' : '操作說明'}
        </button>
        <button
          className="floor-plan__layer-trigger"
          type="button"
          onClick={onToggleLayerPanel}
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
            title="重做 (Ctrl+Shift+Z / Ctrl+Y)"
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
              <dt><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> 或 <kbd>Ctrl</kbd>+<kbd>Y</kbd></dt>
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
            <strong>圖層順序</strong>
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
                    onSetDraggedLayerIndex(orderIndex);
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    onSetDragOverLayerIndex(orderIndex);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget) && dragOverLayerIndex === orderIndex) {
                      onSetDragOverLayerIndex(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedLayerIndex !== null && draggedLayerIndex !== orderIndex) {
                      // Move the dragged layer to where it was dropped, not the reverse.
                      onReorderCanvasLayerToIndex(layerItems[draggedLayerIndex].ref, orderIndex);
                    }
                    onSetDraggedLayerIndex(null);
                    onSetDragOverLayerIndex(null);
                  }}
                  onDragEnd={() => {
                    onSetDraggedLayerIndex(null);
                    onSetDragOverLayerIndex(null);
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
  );
}
