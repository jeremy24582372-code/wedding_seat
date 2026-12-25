import { useCallback, useMemo } from 'react';
import { buildCsvExportRows } from '../utils/csvExportBuilder';
import {
  buildFloorDesignSvgExport,
  createFloorDesignDownloadBlob,
  downloadFloorDesignBlob,
} from '../utils/floorDesignImageExport';
import { buildWeddingFloorPrintHTML } from '../utils/floorPrintHTMLBuilder';
import { buildJsonBackup } from '../utils/jsonExportBuilder';
import {
  buildPortableSnapshot,
  buildPortableSnapshotFileName,
} from '../utils/portableSnapshot';
import { buildPrintHTML } from '../utils/printHTMLBuilder';
import { buildCateringPrintHTML, buildReceptionPrintHTML } from '../utils/venuePrintHTMLBuilder';
import { buildVenueSheets } from '../utils/venueReports';
import { formatExportDate } from '../utils/exportShared';
import { normalizeFloorDesignExportSettings } from '../utils/workspaceSettings';
import { buildEncryptedPortableSnapshotFileName, encryptPortableSnapshot } from '../utils/encryptedPortableSnapshot';
import { openPrintDocument } from '../utils/printWindow';
import { xlsxModule } from '../utils/lazyModule';

/**
 * Export utilities for JSON, CSV/Excel, and print-based PDF.
 * JSON is a restore-grade AppState backup. CSV/Excel and PDFs are handoff formats.
 */
export function useExport(state, options = {}) {
  const workspaceSettings = options.workspaceSettings;
  const coupleNames = workspaceSettings?.coupleNames;
  const requestConfirm = options.requestConfirm;
  const toast = options.toast;
  const onPortableSnapshotExported = options.onPortableSnapshotExported;
  const takeBackupBaseline = options.takeBackupBaseline;
  const currentEvent = options.currentEvent;
  const floorPlanSettings = workspaceSettings?.floorPlan;
  const floorDesignOptions = useMemo(() => {
    const settings = normalizeFloorDesignExportSettings(workspaceSettings?.floorDesignExport);

    return {
      layoutMode: settings.layoutMode,
      minHorizontalTableGapMm: settings.horizontal,
      minVerticalTableGapMm: settings.vertical,
      guestNameFontScale: settings.guestNameFontScale,
      showTableOccupancy: settings.showTableOccupancy,
      canvasWidth: floorPlanSettings?.canvasWidth,
      canvasHeight: floorPlanSettings?.canvasHeight,
    };
  }, [
    workspaceSettings?.floorDesignExport,
    floorPlanSettings?.canvasWidth,
    floorPlanSettings?.canvasHeight,
  ]);
  const exportJSON = useCallback(() => {
    if (!state) return;

    const json = JSON.stringify(buildJsonBackup(state), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `排座位_${formatExportDate()}.json`);
    URL.revokeObjectURL(url);
  }, [state]);

  const exportPortableSnapshot = useCallback(async () => {
    if (!state) return { status: 'error', error: new Error('目前沒有可匯出的活動資料') };

    // Taken now, together with `state`: edits made while the dialogs are open or the file
    // is being encrypted are not in it.
    const baseline = takeBackupBaseline?.();
    const exportChoice = typeof requestConfirm === 'function'
      ? await requestConfirm(buildPortableSnapshotExportConfirmConfig())
      : 'secondary';
    if (!exportChoice) return { status: 'cancelled' };

    try {
      const snapshot = buildPortableSnapshot(state, workspaceSettings, undefined, { activity: currentEvent });
      if (exportChoice === 'secondary') {
        downloadPortableSnapshot(snapshot);
        onPortableSnapshotExported?.(snapshot.exportedAt, snapshot.activity?.id, baseline);
        toast?.success?.('完整快照已匯出');
        return { status: 'success', exportedAt: snapshot.exportedAt, encrypted: false };
      }

      const exported = await downloadEncryptedPortableSnapshot(snapshot, toast);
      if (!exported) return { status: 'cancelled' };
      onPortableSnapshotExported?.(snapshot.exportedAt, snapshot.activity?.id, baseline);
      toast?.success?.('加密完整快照已匯出');
      return { status: 'success', exportedAt: snapshot.exportedAt, encrypted: true };
    } catch (error) {
      console.error('[useExport] Portable snapshot export failed:', error);
      toast?.error?.(error.message ?? '完整快照匯出失敗');
      return { status: 'error', error };
    }
  }, [currentEvent, onPortableSnapshotExported, requestConfirm, state, takeBackupBaseline, toast, workspaceSettings]);

  const exportCSV = useCallback(function exportExcel() {
    if (!state) return undefined;

    const write = XLSX => {
      const rows = buildCsvExportRows(state);
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '賓客座位表');
      buildVenueSheets(state, currentEvent).forEach(sheet => {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name);
      });
      XLSX.writeFile(wb, `排座位_${formatExportDate()}.xlsx`);
    };

    // Already fetched (the export menu asks for it): download inside the click.
    if (xlsxModule.get()) return write(xlsxModule.get());

    toast?.info?.('正在準備 Excel 匯出…');
    return xlsxModule.load().then(write).catch(error => {
      console.error('[useExport] Excel export failed:', error);
      if (xlsxModule.stillFailing()) {
        toast?.action?.('Excel 匯出元件仍無法載入，請重新整理頁面。', { label: '重新整理', onClick: () => window.location.reload() });
      } else {
        toast?.action?.('Excel 匯出元件載入失敗，請檢查網路後再試。', { label: '重試', onClick: exportExcel });
      }
    });
  }, [currentEvent, state, toast]);

  const exportPDF = useCallback(() => {
    if (!state) return;

    try {
      openPrintDocument({
        html: buildPrintHTML(state, currentEvent),
        popupMessage: '請先允許瀏覽器開啟彈出視窗，再點選「匯出座位表」。\n（網址列右方通常有封鎖提示）',
        failureMessage: 'PDF 匯出失敗，請稍後再試',
        logLabel: 'PDF export',
      });
    } catch (err) {
      console.error('[useExport] PDF export failed:', err);
      alert('PDF 匯出失敗，請稍後再試');
    }
  }, [currentEvent, state]);

  // Built and opened without awaiting anything, so the window opens inside the click.
  const printVenueList = useCallback((buildHtml, label) => {
    if (!state) return;

    try {
      openPrintDocument({
        html: buildHtml(state, currentEvent),
        popupMessage: `請先允許瀏覽器開啟彈出視窗，再點選「${label}」。\n（網址列右方通常有封鎖提示）`,
        failureMessage: `${label}匯出失敗，請稍後再試`,
        logLabel: 'Venue list export',
      });
    } catch (err) {
      console.error('[useExport] Venue list export failed:', err);
      alert(`${label}匯出失敗，請稍後再試`);
    }
  }, [currentEvent, state]);

  const exportReceptionList = useCallback(
    () => printVenueList(buildReceptionPrintHTML, '招待版名單'),
    [printVenueList]
  );
  const exportCateringList = useCallback(
    () => printVenueList(buildCateringPrintHTML, '餐廳版統計'),
    [printVenueList]
  );

  const exportFloorPDF = useCallback(async () => {
    if (!state) return;

    try {
      const artifact = buildFloorDesignSvgExport(state, {
        floorDesign: floorDesignOptions,
        coupleNames,
      });
      if (!await confirmFloorDesignWarnings(artifact.layoutModel, '桌次圖 PDF', requestConfirm)) return;

      openPrintDocument({
        html: buildWeddingFloorPrintHTML(state, {
          floorDesign: floorDesignOptions,
          floorDesignLayoutModel: artifact.layoutModel,
          coupleNames,
        }),
        popupMessage: '請先允許瀏覽器開啟彈出視窗，再點選「匯出桌次圖」。\n（網址列右方通常有封鎖提示）',
        failureMessage: '桌次圖 PDF 匯出失敗，請稍後再試',
        logLabel: 'Floor PDF export',
      });
    } catch (err) {
      console.error('[useExport] Floor PDF export failed:', err);
      alert('桌次圖 PDF 匯出失敗，請稍後再試');
    }
  }, [state, floorDesignOptions, coupleNames, requestConfirm]);

  const exportFloorDesignSVG = useCallback(async () => {
    if (!state) return;

    try {
      const artifact = buildFloorDesignSvgExport(state, {
        floorDesign: floorDesignOptions,
        coupleNames,
      });
      if (!await confirmFloorDesignWarnings(artifact.layoutModel, '座位圖 SVG', requestConfirm)) return;

      const blob = await createFloorDesignDownloadBlob(artifact, 'svg');
      downloadFloorDesignBlob(blob, artifact.fileNames.svg);
    } catch (err) {
      console.error('[useExport] Floor design SVG export failed:', err);
      alert(err.userMessage ?? '座位圖 SVG 匯出失敗，請稍後再試');
    }
  }, [state, floorDesignOptions, coupleNames, requestConfirm]);

  const exportFloorDesignPNG = useCallback(async () => {
    if (!state) return;

    try {
      const artifact = buildFloorDesignSvgExport(state, {
        floorDesign: floorDesignOptions,
        coupleNames,
      });
      if (!await confirmFloorDesignWarnings(artifact.layoutModel, '座位圖 PNG', requestConfirm)) return;

      const blob = await createFloorDesignDownloadBlob(artifact, 'png');
      downloadFloorDesignBlob(blob, artifact.fileNames.png);
    } catch (err) {
      console.error('[useExport] Floor design PNG export failed:', err);
      alert(err.userMessage ?? '座位圖 PNG 匯出失敗，請稍後再試');
    }
  }, [state, floorDesignOptions, coupleNames, requestConfirm]);


  return {
    exportJSON,
    exportPortableSnapshot,
    exportCSV,
    exportPDF,
    exportReceptionList,
    exportCateringList,
    exportFloorPDF,
    exportFloorDesignSVG,
    exportFloorDesignPNG,
  };
}

function buildPortableSnapshotExportConfirmConfig() {
  return {
    kicker: '匯出備份',
    title: '這份完整快照要加密嗎？',
    description: '一般完整快照可直接匯入；加密完整快照會要求密碼，適合要傳給他人或放到雲端時使用。',
    tone: 'warning',
    items: [
      '不加密：下載標準 JSON 完整快照，匯入時不需要密碼。',
      '加密：下載受密碼保護的完整快照，匯入時必須輸入同一組密碼。',
    ],
    details: [
      '兩種方式都包含目前活動、排座資料、畫布設定與桌次圖姓名微調。',
    ],
    cancelLabel: '取消匯出',
    secondaryLabel: '不加密匯出',
    secondaryTone: 'secondary',
    confirmLabel: '加密匯出',
    confirmTone: 'primary',
  };
}

function downloadPortableSnapshot(snapshot) {
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, buildPortableSnapshotFileName());
  URL.revokeObjectURL(url);
}

async function downloadEncryptedPortableSnapshot(snapshot, toast) {
  const passphrase = window.prompt('請輸入加密密碼。匯入時需要同一組密碼。');
  if (!passphrase) return false;
  const confirmation = window.prompt('請再次輸入加密密碼。');
  if (confirmation !== passphrase) {
    toast?.error?.('兩次密碼不一致，已取消加密匯出');
    return false;
  }

  const encrypted = await encryptPortableSnapshot(snapshot, passphrase);
  const json = JSON.stringify(encrypted, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, buildEncryptedPortableSnapshotFileName(buildPortableSnapshotFileName()));
  URL.revokeObjectURL(url);
  return true;
}

async function confirmFloorDesignWarnings(layoutModel, label, requestConfirm) {
  const warnings = layoutModel?.warnings ?? [];
  if (warnings.length === 0) return true;

  if (typeof requestConfirm !== 'function') {
    return true;
  }

  return requestConfirm(buildFloorDesignWarningConfirm(layoutModel, label));
}

function buildFloorDesignWarningConfirm(layoutModel, label) {
  const warnings = layoutModel?.warnings ?? [];
  const spacingMetrics = layoutModel?.spacingMetrics ?? {};

  return {
    kicker: '匯出版面提醒',
    title: `${label} 目前有風險狀態`,
    description: '系統會保留互動畫布的桌位比例，不會自動切換成 aligned-grid 或重新排列桌位。',
    tone: 'warning',
    items: warnings.map(warning => warning.message),
    metrics: [
      {
        label: '姓名碰撞',
        value: String(spacingMetrics.collisionCount ?? 0),
      },
      {
        label: '最小桌距',
        value: formatMm(spacingMetrics.minimumTableGapMm),
        note: `需求 ${formatMm(layoutModel?.minTableGapMm)}`,
      },
      {
        label: '左右 / 上下',
        value: `${formatMm(spacingMetrics.minimumHorizontalTableGapMm)} / ${formatMm(spacingMetrics.minimumVerticalTableGapMm)}`,
        note: `需求 ${formatMm(layoutModel?.minHorizontalTableGapMm)} / ${formatMm(layoutModel?.minVerticalTableGapMm)}`,
      },
    ],
    details: [
      'source-position：依互動畫布位置做等比例輸出，是目前預設模式。',
      'aligned-grid：會重新排列桌距與欄列，必須由使用者明確選擇；此確認不會自動切換。',
    ],
    cancelLabel: '返回調整',
    confirmLabel: `仍要匯出 ${label}`,
    confirmTone: 'warning',
  };
}

function formatMm(value) {
  return Number.isFinite(value) ? `${Math.round(value * 10) / 10} mm` : '-';
}

function triggerDownload(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
