import { useState } from 'react';
import './Toolbar.css';
import { VENUE_ELEMENT_TYPES } from '../utils/constants';

export default function Toolbar({
  onImport,
  onUseExample,
  onAddTable,
  addTableDisabled = false,
  addTableDisabledReason = '',
  onOpenAddGuest,
  onOpenAutoSeat,
  onOpenCanvasSettings,
  onCreateVenueElement,
  onExportJSON,
  onExportCSV,
  onExportPDF,
  onExportFloorPDF,
  onExportFloorDesignSVG,
  onExportFloorDesignPNG,
  onExportPortableSnapshot,
  onImportPortableSnapshot,
  importLoading,
  mobileWorkspace = false,
  mobileImportDialogOpen = false,
  mobileExportDialogOpen = false,
  onOpenMobileImportDialog,
  onOpenMobileExportDialog,
  onCloseMobileSheet,
}) {
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [objectOpen, setObjectOpen] = useState(false);

  const closeMenus = () => {
    setImportOpen(false);
    setExportOpen(false);
    setObjectOpen(false);
  };

  const handleExportClick = (fn) => {
    fn();
    closeMenus();
  };

  const handleImportClick = (fn) => {
    fn();
    closeMenus();
    if (mobileWorkspace) onCloseMobileSheet?.();
  };

  const handleImportToggle = () => {
    setExportOpen(false);
    setObjectOpen(false);
    if (mobileWorkspace) {
      setImportOpen(false);
      onOpenMobileImportDialog?.();
      return;
    }
    setImportOpen(value => !value);
  };

  const handleExportToggle = () => {
    setImportOpen(false);
    setObjectOpen(false);
    if (mobileWorkspace) {
      setExportOpen(false);
      onOpenMobileExportDialog?.();
      return;
    }
    setExportOpen(value => !value);
  };

  const handleUseExample = () => {
    closeMenus();
    onUseExample?.();
  };

  const handleCreateVenueElement = (type) => {
    onCreateVenueElement?.(type);
    closeMenus();
    if (mobileWorkspace) onCloseMobileSheet?.();
  };

  const handleOpenAutoSeat = () => {
    closeMenus();
    onOpenAutoSeat();
  };

  const handleOpenAddGuest = () => {
    closeMenus();
    onOpenAddGuest();
  };

  const handleAddTableClick = () => {
    if (addTableDisabled) return;
    closeMenus();
    onAddTable();
  };

  const addTableTooltip = addTableDisabled ? addTableDisabledReason : undefined;

  return (
    <header className="toolbar" aria-label="座位圖操作列">
      <div className="toolbar__context">
        <strong>座位圖工具</strong>
        <span>安排賓客與管理桌次</span>
      </div>

      <div className="toolbar__groups">
        <ToolbarGroup label="安排">
          <button className="btn btn-secondary toolbar__btn" onClick={handleOpenAutoSeat} id="btn-auto-seat" aria-label="開啟自動排座規則">
            自動排座
          </button>
          <button className="btn btn-secondary toolbar__btn" onClick={handleOpenAddGuest} id="btn-add-guest" aria-label="手動新增賓客">
            新增賓客
          </button>
          <span
            className={`toolbar__btn-tooltip-wrap${addTableDisabled ? ' toolbar__btn-tooltip-wrap--active' : ''}`}
            data-tooltip={addTableTooltip}
            tabIndex={addTableDisabled ? 0 : undefined}
            aria-label={addTableDisabled ? `新增桌次停用：${addTableDisabledReason}` : undefined}
          >
            <button
              className="btn btn-secondary toolbar__btn"
              onClick={handleAddTableClick}
              disabled={addTableDisabled}
              id="btn-add-table"
              aria-label={addTableDisabled ? `新增桌次，${addTableDisabledReason}` : '新增桌次'}
            >
              新增桌次
            </button>
          </span>
          <div className="toolbar__export-wrapper">
            <button
              className="btn btn-secondary toolbar__btn"
              onClick={() => {
                setObjectOpen(value => !value);
                setImportOpen(false);
                setExportOpen(false);
              }}
              disabled={!onCreateVenueElement}
              id="btn-add-object"
              aria-haspopup="true"
              aria-expanded={objectOpen}
              aria-controls="toolbar-add-object-menu"
            >
              新增物件
            </button>
            {objectOpen ? (
              <div className="toolbar__export-menu" role="menu" id="toolbar-add-object-menu" aria-label="選擇要新增的物件">
                {VENUE_ELEMENT_TYPES.map(type => (
                  <ExportItem
                    key={type.id}
                    id={`btn-add-object-${type.id}`}
                    onClick={() => handleCreateVenueElement(type.id)}
                  >
                    {type.label}
                  </ExportItem>
                ))}
              </div>
            ) : null}
          </div>
        </ToolbarGroup>

        <ToolbarGroup label="設定">
          <button
            className="btn btn-secondary toolbar__btn toolbar__btn--icon"
            onClick={onOpenCanvasSettings}
            id="btn-canvas-settings"
            title="畫布大小設定"
            aria-label="開啟畫布大小設定"
          >
            ⚙ 畫布
          </button>
        </ToolbarGroup>

        <ToolbarGroup label="資料">
          <button
            className="btn btn-secondary toolbar__btn"
            onClick={onImport}
            disabled={importLoading}
            id="btn-import-sheets"
            aria-label="開啟匯入賓客窗格"
            data-tour="import-list"
          >
            {importLoading ? '匯入中…' : '匯入賓客'}
          </button>
          <button
            className="btn btn-secondary toolbar__btn"
            onClick={handleUseExample}
            disabled={!onUseExample}
            id="btn-use-example"
            aria-label="建立匿名匯入範例活動"
            data-tour="import-example"
          >
            匯入範例
          </button>
        </ToolbarGroup>

        <ToolbarGroup label="輸出">
          <div className="toolbar__export-wrapper">
            <button
              className="btn btn-secondary toolbar__btn"
              onClick={handleImportToggle}
              id="btn-import-snapshot"
              aria-haspopup={mobileWorkspace ? 'dialog' : 'menu'}
              aria-controls={mobileWorkspace ? 'mobile-import-options-dialog' : 'toolbar-import-menu'}
              aria-expanded={mobileWorkspace ? mobileImportDialogOpen : importOpen}
            >
              匯入
            </button>
            {!mobileWorkspace && importOpen ? (
              <div className="toolbar__export-menu" role="menu" id="toolbar-import-menu">
                <ExportItem id="btn-import-portable-snapshot" onClick={() => handleImportClick(onImportPortableSnapshot)}>
                  匯入備份
                </ExportItem>
              </div>
            ) : null}
          </div>

          <div className="toolbar__export-wrapper">
            <button
              className="btn btn-secondary toolbar__btn"
              onClick={handleExportToggle}
              id="btn-export"
              aria-haspopup={mobileWorkspace ? 'dialog' : 'menu'}
              aria-controls={mobileWorkspace ? 'mobile-export-options-dialog' : 'toolbar-export-menu'}
              aria-expanded={mobileWorkspace ? mobileExportDialogOpen : exportOpen}
              data-tour="export-menu"
            >
              匯出
            </button>
            {!mobileWorkspace && exportOpen ? (
              <div className="toolbar__export-menu" role="menu" id="toolbar-export-menu">
                <ExportItem id="btn-export-json" onClick={() => handleExportClick(onExportJSON)}>匯出 JSON</ExportItem>
                <ExportItem id="btn-export-csv" onClick={() => handleExportClick(onExportCSV)}>匯出 Excel</ExportItem>
                <ExportItem id="btn-export-pdf" onClick={() => handleExportClick(onExportPDF)}>座位清單 PDF</ExportItem>
                <ExportItem id="btn-export-floor-pdf" onClick={() => handleExportClick(onExportFloorPDF)}>桌次圖 PDF</ExportItem>
                <ExportItem id="btn-export-floor-design-png" dataTour="floor-design-png" onClick={() => handleExportClick(onExportFloorDesignPNG)}>桌次圖 PNG</ExportItem>
                <ExportItem id="btn-export-floor-design-svg" onClick={() => handleExportClick(onExportFloorDesignSVG)}>桌次圖 SVG</ExportItem>
                <ExportItem id="btn-export-portable-snapshot" dataTour="portable-snapshot-export" onClick={() => handleExportClick(onExportPortableSnapshot)}>匯出備份</ExportItem>
              </div>
            ) : null}
          </div>
        </ToolbarGroup>
      </div>
    </header>
  );
}

function ToolbarGroup({ label, children }) {
  return (
    <section className="toolbar__group" aria-label={`${label}操作`}>
      <span className="toolbar__group-label">{label}</span>
      <div className="toolbar__group-actions">{children}</div>
    </section>
  );
}

function ExportItem({ id, dataTour, onClick, children }) {
  return (
    <button type="button" className="toolbar__export-item" onClick={onClick} role="menuitem" id={id} data-tour={dataTour}>
      {children}
    </button>
  );
}
