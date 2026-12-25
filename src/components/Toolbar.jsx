import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import './Toolbar.css';
import { VENUE_ELEMENT_TYPES } from '../utils/constants';
import { claimOnboardingIntent, createOnboardingResult } from '../utils/onboardingCoordinator';

const Toolbar = forwardRef(function Toolbar({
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
  onExportReceptionList,
  onExportCateringList,
  onExportFloorPDF,
  onExportFloorDesignSVG,
  onExportFloorDesignPNG,
  onExportPortableSnapshot,
  onImportPortableSnapshot,
  importLoading,
  mobileWorkspace = false,
  compact = false,
  onExportIntent,
  mobileImportDialogOpen = false,
  mobileExportDialogOpen = false,
  onOpenMobileImportDialog,
  onOpenMobileExportDialog,
  onCloseMobileSheet,
  onOnboardingResult,
}, ref) {
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [objectOpen, setObjectOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const handledOnboardingCommandsRef = useRef(new Set());

  const closeMenus = () => {
    setImportOpen(false);
    setExportOpen(false);
    setObjectOpen(false);
    setMoreOpen(false);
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
    setMoreOpen(false);
    if (mobileWorkspace) {
      setImportOpen(false);
      onOpenMobileImportDialog?.();
      return;
    }
    setImportOpen(value => !value);
  };

  const openExport = () => {
    onExportIntent?.();
    setImportOpen(false);
    setObjectOpen(false);
    setMoreOpen(false);
    if (mobileWorkspace) {
      setExportOpen(false);
      onOpenMobileExportDialog?.();
      return;
    }
    setExportOpen(true);
  };

  const handleExportToggle = () => {
    if (mobileWorkspace || !exportOpen) {
      openExport();
      return;
    }
    setExportOpen(false);
  };

  const handleUseExample = () => {
    closeMenus();
    return onUseExample?.();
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
  const venueItems = VENUE_ELEMENT_TYPES.map(type => (
    <ExportItem
      key={type.id}
      id={`btn-add-object-${type.id}`}
      onClick={() => handleCreateVenueElement(type.id)}
    >
      {compact ? `新增${type.label}` : type.label}
    </ExportItem>
  ));

  useImperativeHandle(ref, () => ({
    closeMenus,
    openExport,
    handleOnboardingIntent(intent) {
      if (!claimOnboardingIntent(intent, handledOnboardingCommandsRef.current)) return null;
      const report = (status, error) => {
        const result = createOnboardingResult(intent, status, {
          ...(error ? { error: error.message ?? String(error) } : {}),
        });
        onOnboardingResult?.(result);
        return result;
      };

      if (intent.kind === 'cancel' || intent.kind === 'reverse' || intent.kind === 'prepare') {
        closeMenus();
        return report(intent.kind === 'prepare' ? 'ready' : 'success');
      }

      if (
        intent.kind === 'execute'
        && (intent.stepId === 'export-menu-png' || intent.stepId === 'export-menu-backup')
      ) {
        openExport();
        return report('success');
      }

      return report('error', new Error('不支援的匯出引導操作'));
    },
  }));

  return (
    <header className={`toolbar${compact ? ' toolbar--compact' : ''}`} aria-label="座位圖操作列">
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
          {compact ? null : (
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
                  {venueItems}
                </div>
              ) : null}
            </div>
          )}
        </ToolbarGroup>

        {compact ? null : (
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
        )}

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
                <ExportItem id="btn-export-reception" onClick={() => handleExportClick(onExportReceptionList)}>招待版 PDF</ExportItem>
                <ExportItem id="btn-export-catering" onClick={() => handleExportClick(onExportCateringList)}>餐廳版 PDF</ExportItem>
                <ExportItem id="btn-export-floor-pdf" onClick={() => handleExportClick(onExportFloorPDF)}>桌次圖 PDF</ExportItem>
                <ExportItem id="btn-export-floor-design-png" dataTour="floor-design-png" onClick={() => handleExportClick(onExportFloorDesignPNG)}>桌次圖 PNG</ExportItem>
                <ExportItem id="btn-export-floor-design-svg" onClick={() => handleExportClick(onExportFloorDesignSVG)}>桌次圖 SVG</ExportItem>
                <ExportItem id="btn-export-portable-snapshot" dataTour="portable-snapshot-export" onClick={() => handleExportClick(onExportPortableSnapshot)}>匯出備份</ExportItem>
              </div>
            ) : null}
          </div>
        </ToolbarGroup>

        {compact ? (
          <div
            className="toolbar__export-wrapper toolbar__more"
            onKeyDown={event => {
              if (event.key !== 'Escape' || !moreOpen) return;
              setMoreOpen(false);
              event.currentTarget.querySelector('button')?.focus();
            }}
          >
            <button
              className="btn btn-secondary toolbar__btn"
              onClick={event => {
                const next = !moreOpen;
                // Safari does not focus a clicked button, and Escape is heard from here.
                event.currentTarget.focus();
                closeMenus();
                setMoreOpen(next);
              }}
              id="btn-toolbar-more"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              aria-controls="toolbar-more-menu"
            >
              更多
            </button>
            {moreOpen ? (
              <div className="toolbar__export-menu" role="menu" id="toolbar-more-menu" aria-label="更多工具">
                <ExportItem id="btn-canvas-settings" onClick={() => handleExportClick(onOpenCanvasSettings)}>
                  畫布大小設定
                </ExportItem>
                {onCreateVenueElement ? venueItems : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
});

export default Toolbar;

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
