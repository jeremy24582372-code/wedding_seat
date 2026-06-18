import { useEffect, useRef, useState } from 'react';
import './Toolbar.css';

export default function Toolbar({
  onImport,
  onAddTable,
  addTableDisabled = false,
  addTableDisabledReason = '',
  onOpenAddGuest,
  onOpenAutoSeat,
  onExportJSON,
  onExportCSV,
  onExportPDF,
  onExportFloorPDF,
  onExportFloorDesignSVG,
  onExportFloorDesignPNG,
  onExportFloorDesignPrompt,
  onExportPortableSnapshot,
  onImportPortableSnapshot,
  onSyncSheets,
  importLoading,
}) {
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [syncState, setSyncState] = useState('idle');
  const syncTimerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => () => {
    mountedRef.current = false;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
  }, []);

  const handleSyncSheets = async () => {
    setSyncState('syncing');
    try {
      await onSyncSheets();
      if (!mountedRef.current) return;
      setSyncState('success');
    } catch {
      if (!mountedRef.current) return;
      setSyncState('error');
    }

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => setSyncState('idle'), 3000);
  };

  const syncLabel = {
    idle: '同步到試算表',
    syncing: '同步中…',
    success: '同步完成',
    error: '同步失敗',
  }[syncState];

  const handleExportClick = (fn) => {
    fn();
    setExportOpen(false);
  };

  const handleImportClick = (fn) => {
    fn();
    setImportOpen(false);
  };

  const handleAddTableClick = () => {
    if (addTableDisabled) return;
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
          <button className="btn btn-primary toolbar__btn" onClick={onOpenAutoSeat} id="btn-auto-seat" aria-label="開啟自動排座規則">
            自動排座
          </button>
          <button className="btn btn-secondary toolbar__btn" onClick={onOpenAddGuest} id="btn-add-guest" aria-label="手動新增賓客">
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
        </ToolbarGroup>

        <ToolbarGroup label="資料">
          <button
            className="btn btn-secondary toolbar__btn"
            onClick={onImport}
            disabled={importLoading}
            id="btn-import-sheets"
            aria-label="從 Google Sheets 匯入賓客"
          >
            {importLoading ? '匯入中…' : '匯入名單'}
          </button>
          <button
            className={`btn toolbar__btn ${
              syncState === 'success' ? 'btn-success' :
              syncState === 'error' ? 'btn-danger' :
              'btn-sync'
            }`}
            onClick={handleSyncSheets}
            disabled={syncState === 'syncing'}
            id="btn-sync-sheets"
            aria-label="同步排位結果到 Google Sheets"
          >
            {syncLabel}
          </button>
        </ToolbarGroup>

        <ToolbarGroup label="輸出">
          <div className="toolbar__export-wrapper">
            <button
              className="btn btn-secondary toolbar__btn"
              onClick={() => {
                setImportOpen(value => !value);
                setExportOpen(false);
              }}
              id="btn-import-snapshot"
              aria-haspopup="true"
              aria-expanded={importOpen}
            >
              匯入
            </button>
            {importOpen ? (
              <div className="toolbar__export-menu" role="menu">
                <ExportItem id="btn-import-portable-snapshot" onClick={() => handleImportClick(onImportPortableSnapshot)}>匯入完整快照</ExportItem>
              </div>
            ) : null}
          </div>

          <div className="toolbar__export-wrapper">
            <button
              className="btn btn-secondary toolbar__btn"
              onClick={() => {
                setExportOpen(value => !value);
                setImportOpen(false);
              }}
              id="btn-export"
              aria-haspopup="true"
              aria-expanded={exportOpen}
            >
              匯出
            </button>
            {exportOpen ? (
              <div className="toolbar__export-menu" role="menu">
                <ExportItem id="btn-export-json" onClick={() => handleExportClick(onExportJSON)}>匯出 JSON</ExportItem>
                <ExportItem id="btn-export-csv" onClick={() => handleExportClick(onExportCSV)}>匯出 Excel</ExportItem>
                <ExportItem id="btn-export-pdf" onClick={() => handleExportClick(onExportPDF)}>座位清單 PDF</ExportItem>
                <ExportItem id="btn-export-floor-pdf" onClick={() => handleExportClick(onExportFloorPDF)}>桌次圖 PDF</ExportItem>
                <ExportItem id="btn-export-floor-design-png" onClick={() => handleExportClick(onExportFloorDesignPNG)}>座位圖設計圖 PNG</ExportItem>
                <ExportItem id="btn-export-floor-design-svg" onClick={() => handleExportClick(onExportFloorDesignSVG)}>座位圖設計圖 SVG</ExportItem>
                <ExportItem id="btn-export-floor-design-prompt" onClick={() => handleExportClick(onExportFloorDesignPrompt)}>AI 生圖提示詞</ExportItem>
                <ExportItem id="btn-export-portable-snapshot" onClick={() => handleExportClick(onExportPortableSnapshot)}>完整備份快照</ExportItem>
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

function ExportItem({ id, onClick, children }) {
  return (
    <button className="toolbar__export-item" onClick={onClick} role="menuitem" id={id}>
      {children}
    </button>
  );
}
