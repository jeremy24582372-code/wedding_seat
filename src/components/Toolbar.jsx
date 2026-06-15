import { useEffect, useRef, useState } from 'react';
import './Toolbar.css';

export default function Toolbar({
  onImport,
  onAddTable,
  onOpenAddGuest,
  onOpenAutoSeat,
  onExportJSON,
  onExportCSV,
  onExportPDF,
  onExportFloorPDF,
  onExportFloorDesignSVG,
  onExportFloorDesignPNG,
  onExportFloorDesignPrompt,
  onSyncSheets,
  importLoading,
}) {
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
          <button className="btn btn-secondary toolbar__btn" onClick={onAddTable} id="btn-add-table" aria-label="新增桌次">
            新增桌次
          </button>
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
              onClick={() => setExportOpen(value => !value)}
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
