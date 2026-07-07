import { useMemo, useRef, useState } from 'react';
import {
  buildFloorDesignSvgExport,
  createFloorDesignSvgBlob,
  renderFloorDesignPngBlob,
} from '../utils/floorDesignImageExport';
import {
  buildFloorDesignLabelOverrideStorageKey,
  normalizeFloorDesignLabelOverrides,
  persistFloorDesignLabelOverrides,
  readFloorDesignLabelOverrides,
} from '../utils/floorDesignLabelOverrides';
import {
  buildFloorDesignVenueOverrideStorageKey,
  normalizeFloorDesignVenueOverrides,
  persistFloorDesignVenueOverrides,
  readFloorDesignVenueOverrides,
} from '../utils/floorDesignVenueOverrides';
import {
  buildFloorDesignTableOverrideStorageKey,
  normalizeFloorDesignTableOverrides,
  persistFloorDesignTableOverrides,
  readFloorDesignTableOverrides,
} from '../utils/floorDesignTableOverrides';
import { buildWeddingFloorPrintHTML } from '../utils/floorPrintHTMLBuilder';
import { openPrintDocument } from '../utils/printWindow';
import {
  DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS,
  normalizeFloorDesignExportSettings,
} from '../utils/workspaceSettings';
import './FloorDesignExportModal.css';

const EXPORT_MODE = {
  pdf: {
    title: '桌次圖 PDF 預覽',
    description: '先調整桌間距並產生預覽，確認後再列印或另存 PDF。',
    actionLabel: '列印 / 存成 PDF',
  },
  png: {
    title: '桌次圖 PNG 預覽',
    description: '先調整桌間距並產生預覽，確認後下載 PNG。',
    actionLabel: '下載 PNG',
  },
  svg: {
    title: '桌次圖 SVG 預覽',
    description: '先調整桌間距並產生預覽，確認後下載 SVG。',
    actionLabel: '下載 SVG',
  },
};

const LAYOUT_MODE_SOURCE_POSITION = 'source-position';
const LAYOUT_MODE_ALIGNED_GRID = 'aligned-grid';
const PREVIEW_ZOOM_MIN = 0.75;
const PREVIEW_ZOOM_MAX = 2.5;
const PREVIEW_ZOOM_STEP = 0.25;

export default function FloorDesignExportModal({
  state,
  mode = 'pdf',
  settings = DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS,
  coupleNames,
  canvasWidth,
  canvasHeight,
  onSettingsChange = () => { },
  onClose,
}) {
  const exportConfig = EXPORT_MODE[mode] ?? EXPORT_MODE.pdf;
  const settingsRef = useRef(null);
  const previewPaperRef = useRef(null);
  const [draftSettings, setDraftSettings] = useState(() => normalizeFloorDesignExportSettings(settings));
  const [preview, setPreview] = useState(null);
  const [labelOverrides, setLabelOverrides] = useState({});
  const [venueOverrides, setVenueOverrides] = useState({});
  const [tableOverrides, setTableOverrides] = useState({});
  const [activeDrag, setActiveDrag] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
  const labelOverrideCount = Object.keys(labelOverrides).length;
  const venueOverrideCount = Object.keys(venueOverrides).length;
  const tableOverrideCount = Object.keys(tableOverrides).length;
  const isStale = preview && (
    preview.settings.layoutMode !== draftSettings.layoutMode ||
    preview.settings.horizontal !== draftSettings.horizontal ||
    preview.settings.vertical !== draftSettings.vertical ||
    preview.settings.guestNameFontScale !== draftSettings.guestNameFontScale ||
    preview.settings.showTableOccupancy !== draftSettings.showTableOccupancy ||
    preview.settings.contentOffsetY !== draftSettings.contentOffsetY ||
    preview.settings.centerAisleGap !== draftSettings.centerAisleGap
  );
  const canExport = preview && !isStale && !isExporting;
  const tableDragEnabled = preview?.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID && !isStale;
  const model = preview?.artifact.layoutModel ?? null;
  const hasWarnings = (model?.warnings?.length ?? 0) > 0;
  const spacingMetrics = model?.spacingMetrics ?? null;
  const tableDiameter = model?.tables?.[0]?.printPosition?.seatOrbitRadius != null
    ? Math.round(model.tables[0].printPosition.seatOrbitRadius * 2 * 100) / 100
    : (model?.tables?.[0]?.printPosition?.diameter ?? null);

  const helperText = useMemo(() => {
    if (!preview) {
      return draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
        ? '依據設定調整會重新整理輸出桌距；姓名與場地物件可拖到列印日期下方約 2mm，桌子仍限制在內容區。'
        : '保留原有桌距會依互動畫布比例輸出；姓名與場地物件可拖到列印日期下方約 2mm。';
    }
    if (isStale) return '預覽設定已變更，請重新產生預覽；下載與列印會等到預覽更新後才開放。';
    return preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
      ? '目前預覽已依據設定調整桌距；姓名與場地物件可上移到列印日期下方約 2mm，桌子仍限制在內容區。'
      : '目前預覽已保留原有桌距；姓名與場地物件可上移到列印日期下方約 2mm，間距設定作為警示門檻。';
  }, [draftSettings.layoutMode, isStale, preview]);

  const buildFloorDesignOptions = (settings, overrides = {}) => ({
    layoutMode: settings.layoutMode,
    minHorizontalTableGapMm: settings.horizontal,
    minVerticalTableGapMm: settings.vertical,
    guestNameFontScale: settings.guestNameFontScale,
    showTableOccupancy: settings.showTableOccupancy,
    contentOffsetY: settings.contentOffsetY,
    centerAisleGap: settings.centerAisleGap,
    labelOverrides: overrides.label ?? {},
    venueElementOverrides: overrides.venue ?? {},
    tableOverrides: settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID ? (overrides.table ?? {}) : {},
    canvasWidth,
    canvasHeight,
  });

  const buildArtifact = (date, settings, overrides = {}) => buildFloorDesignSvgExport(state, {
    date,
    floorDesign: buildFloorDesignOptions(settings, overrides),
    coupleNames,
  });

  const applyLabelOverrides = overrides => {
    const normalized = normalizeFloorDesignLabelOverrides(overrides);
    setLabelOverrides(normalized);
    setPreview(current => {
      if (!current) return current;

      persistFloorDesignLabelOverrides(current.storageKeys.label, normalized);
      return {
        ...current,
        artifact: buildArtifact(current.date, current.settings, { label: normalized, venue: venueOverrides, table: tableOverrides }),
      };
    });
  };

  const applyVenueOverrides = overrides => {
    const normalized = normalizeFloorDesignVenueOverrides(overrides);
    setVenueOverrides(normalized);
    setPreview(current => {
      if (!current) return current;

      persistFloorDesignVenueOverrides(current.storageKeys.venue, normalized);
      return {
        ...current,
        artifact: buildArtifact(current.date, current.settings, { label: labelOverrides, venue: normalized, table: tableOverrides }),
      };
    });
  };

  const applyTableOverrides = overrides => {
    const normalized = normalizeFloorDesignTableOverrides(overrides);
    setTableOverrides(normalized);
    setPreview(current => {
      if (!current) return current;

      persistFloorDesignTableOverrides(current.storageKeys.table, normalized);
      return {
        ...current,
        artifact: buildArtifact(current.date, current.settings, { label: labelOverrides, venue: venueOverrides, table: normalized }),
      };
    });
  };

  const handleGeneratePreview = () => {
    try {
      const date = new Date();
      const baseArtifact = buildArtifact(date, draftSettings);
      const layoutSignature = baseArtifact.layoutModel.baseLayoutSignature ?? baseArtifact.layoutModel.layoutSignature;
      const storageKeys = {
        label: buildFloorDesignLabelOverrideStorageKey(layoutSignature),
        venue: buildFloorDesignVenueOverrideStorageKey(layoutSignature),
        table: buildFloorDesignTableOverrideStorageKey(layoutSignature),
      };
      
      const storedLabelOverrides = readFloorDesignLabelOverrides(storageKeys.label);
      const storedVenueOverrides = readFloorDesignVenueOverrides(storageKeys.venue);
      const storedTableOverrides = draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
        ? readFloorDesignTableOverrides(storageKeys.table)
        : {};
      
      const hasStoredOverrides = Object.keys(storedLabelOverrides).length > 0 || Object.keys(storedVenueOverrides).length > 0 || Object.keys(storedTableOverrides).length > 0;
      const artifact = hasStoredOverrides
        ? buildArtifact(date, draftSettings, { label: storedLabelOverrides, venue: storedVenueOverrides, table: storedTableOverrides })
        : baseArtifact;

      setLabelOverrides(storedLabelOverrides);
      setVenueOverrides(storedVenueOverrides);
      setTableOverrides(storedTableOverrides);
      setPreview({
        artifact,
        date,
        settings: { ...draftSettings },
        storageKeys,
      });
    } catch (err) {
      console.error('[FloorDesignExportModal] preview failed:', err);
      alert('桌次圖預覽產生失敗，請稍後再試');
    }
  };

  const handleSettingChange = (setting, value) => {
    const nextSettings = normalizeFloorDesignExportSettings({
      ...draftSettings,
      [setting]: value,
    });
    setDraftSettings(nextSettings);
    onSettingsChange(nextSettings);
  };

  const handleExport = async () => {
    if (!canExport) return;

    setIsExporting(true);
    try {
      const options = {
        date: preview.date,
        floorDesignLayoutModel: preview.artifact.layoutModel,
        coupleNames,
        floorDesign: {
          layoutMode: preview.settings.layoutMode,
          minHorizontalTableGapMm: preview.settings.horizontal,
          minVerticalTableGapMm: preview.settings.vertical,
          guestNameFontScale: preview.settings.guestNameFontScale,
          showTableOccupancy: preview.settings.showTableOccupancy,
          labelOverrides,
          venueElementOverrides: venueOverrides,
          tableOverrides: preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID ? tableOverrides : {},
          canvasWidth,
          canvasHeight,
        },
      };

      if (mode === 'pdf') {
        openPrintDocument({
          html: buildWeddingFloorPrintHTML(state, options),
          popupMessage: '請先允許瀏覽器開啟彈出視窗，再點選「列印 / 存成 PDF」。\n（網址列右方通常有封鎖提示）',
          failureMessage: '桌次圖 PDF 匯出失敗，請稍後再試',
          logLabel: 'Floor PDF preview export',
        });
        return;
      }

      if (mode === 'png') {
        const blob = await renderFloorDesignPngBlob(preview.artifact.svg, { size: preview.artifact.rasterSize });
        const url = URL.createObjectURL(blob);
        triggerDownload(url, preview.artifact.fileNames.png);
        URL.revokeObjectURL(url);
        return;
      }

      const blob = createFloorDesignSvgBlob(preview.artifact.svg);
      const url = URL.createObjectURL(blob);
      triggerDownload(url, preview.artifact.fileNames.svg);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[FloorDesignExportModal] export failed:', err);
      alert(`${exportConfig.actionLabel}失敗，請稍後再試`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleReturnToAdjust = () => {
    const firstControl = settingsRef.current?.querySelector('input, button');
    if (firstControl instanceof HTMLElement) {
      firstControl.focus();
    }
  };

  const handlePreviewPointerDown = event => {
    if (!preview || isStale || event.button > 0) return;

    if (event.target instanceof Element) {
      const labelNode = event.target.closest('.wfp-seat-label');
      if (labelNode) {
        const guestId = labelNode.getAttribute('data-guest-id');
        const label = findSeatLabel(preview.artifact.layoutModel, guestId);
        const point = getSvgPointFromEvent(event, previewPaperRef.current);
        if (!guestId || !label || !point) return;

        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setActiveDrag({
          type: 'label',
          id: guestId,
          pointerId: event.pointerId,
          offsetX: point.x - label.labelBox.x,
          offsetY: point.y - label.labelBox.y,
        });
        return;
      }
      
      const venueNode = event.target.closest('.wfp-design-venue-element');
      if (venueNode) {
        const venueId = venueNode.getAttribute('data-venue-id');
        const venueBox = findVenueElementBox(preview.artifact.layoutModel, venueId);
        const point = getSvgPointFromEvent(event, previewPaperRef.current);
        if (!venueId || !venueBox || !point) return;

        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setActiveDrag({
          type: 'venue',
          id: venueId,
          pointerId: event.pointerId,
          offsetX: point.x - venueBox.x,
          offsetY: point.y - venueBox.y,
        });
        return;
      }

      if (preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID) {
        const tableNode = event.target.closest('.wfp-design-table');
        if (tableNode) {
          const tableId = tableNode.getAttribute('data-table-id');
          const tableBox = findTableBox(preview.artifact.layoutModel, tableId);
          const point = getSvgPointFromEvent(event, previewPaperRef.current);
          if (!tableId || !tableBox || !point) return;

          event.preventDefault();
          event.currentTarget.setPointerCapture?.(event.pointerId);
          setActiveDrag({
            type: 'table',
            id: tableId,
            pointerId: event.pointerId,
            offsetX: point.x - tableBox.x,
            offsetY: point.y - tableBox.y,
          });
        }
      }
    }
  };

  const handlePreviewPointerMove = event => {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId || !preview || isStale) return;

    const point = getSvgPointFromEvent(event, previewPaperRef.current);
    if (!point) return;

    event.preventDefault();

    if (activeDrag.type === 'label') {
      const label = findSeatLabel(preview.artifact.layoutModel, activeDrag.id);
      const nextPoint = clampOverridePoint(
        {
          x: point.x - activeDrag.offsetX,
          y: point.y - activeDrag.offsetY,
        },
        label?.labelBox,
        getManualAdjustmentFrame(preview.artifact.layoutModel)
      );
      applyLabelOverrides({
        ...labelOverrides,
        [activeDrag.id]: nextPoint,
      });
    } else if (activeDrag.type === 'venue') {
      const venueBox = findVenueElementBox(preview.artifact.layoutModel, activeDrag.id);
      const nextPoint = clampOverridePoint(
        {
          x: point.x - activeDrag.offsetX,
          y: point.y - activeDrag.offsetY,
        },
        venueBox,
        getManualAdjustmentFrame(preview.artifact.layoutModel)
      );
      applyVenueOverrides({
        ...venueOverrides,
        [activeDrag.id]: nextPoint,
      });
    } else if (activeDrag.type === 'table' && preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID) {
      const tableBox = findTableBox(preview.artifact.layoutModel, activeDrag.id);
      const nextPoint = clampOverridePoint(
        {
          x: point.x - activeDrag.offsetX,
          y: point.y - activeDrag.offsetY,
        },
        tableBox,
        preview.artifact.layoutModel?.contentFrame
      );
      applyTableOverrides({
        ...tableOverrides,
        [activeDrag.id]: nextPoint,
      });
    }
  };

  const handlePreviewPointerEnd = event => {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;

    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setActiveDrag(null);
  };

  const handleResetLabelOverrides = () => {
    if (activeDrag?.type === 'label') setActiveDrag(null);
    applyLabelOverrides({});
  };

  const handleResetVenueOverrides = () => {
    if (activeDrag?.type === 'venue') setActiveDrag(null);
    applyVenueOverrides({});
  };

  const handleResetTableOverrides = () => {
    if (activeDrag?.type === 'table') setActiveDrag(null);
    applyTableOverrides({});
  };

  const changePreviewZoom = delta => {
    setPreviewZoom(current => clampPreviewZoom(current + delta));
  };

  return (
    <div className="floor-export-modal" role="dialog" aria-modal="true" aria-labelledby="floor-export-title">
      <div className="floor-export-modal__panel">
        <header className="floor-export-modal__header">
          <div>
            <p className="floor-export-modal__kicker">桌次圖匯出預覽</p>
            <h2 id="floor-export-title">{exportConfig.title}</h2>
            <p>{exportConfig.description}</p>
          </div>
          <button className="btn btn-ghost" type="button" onClick={onClose} aria-label="關閉桌次圖預覽" data-tour="floor-preview-close">
            關閉
          </button>
        </header>

        <div className="floor-export-modal__body">
          <aside ref={settingsRef} className="floor-export-modal__settings" aria-label="桌次圖匯出設定">
            <fieldset className="floor-export-modal__mode" aria-label="匯出排列模式">
              <legend>排列模式</legend>
              <label className={draftSettings.layoutMode === LAYOUT_MODE_SOURCE_POSITION ? 'floor-export-modal__mode-option is-selected' : 'floor-export-modal__mode-option'}>
                <input
                  type="radio"
                  name="floor-preview-layout-mode"
                  value={LAYOUT_MODE_SOURCE_POSITION}
                  checked={draftSettings.layoutMode === LAYOUT_MODE_SOURCE_POSITION}
                  onChange={event => handleSettingChange('layoutMode', event.target.value)}
                />
                <span>
                  <strong>保留原有桌距</strong>
                </span>
              </label>
              <label className={draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID ? 'floor-export-modal__mode-option is-selected' : 'floor-export-modal__mode-option'}>
                <input
                  type="radio"
                  name="floor-preview-layout-mode"
                  value={LAYOUT_MODE_ALIGNED_GRID}
                  checked={draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID}
                  onChange={event => handleSettingChange('layoutMode', event.target.value)}
                />
                <span>
                  <strong>依據設定調整</strong>
                </span>
              </label>
            </fieldset>

            {draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID && (
              <div className="floor-export-modal__spacing-controls" aria-label="桌距設定">
                <label className="floor-export-modal__field" htmlFor="floor-preview-min-gap-x">
                  <span>左右最小間距</span>
                  <strong>{draftSettings.horizontal} mm</strong>
                  <input
                    id="floor-preview-min-gap-x"
                    type="range"
                    min="0"
                    max="40"
                    step="1"
                    value={draftSettings.horizontal}
                    onInput={event => handleSettingChange('horizontal', Number(event.target.value))}
                    onChange={event => handleSettingChange('horizontal', Number(event.target.value))}
                  />
                </label>

                <label className="floor-export-modal__field" htmlFor="floor-preview-min-gap-y">
                  <span>上下最小間距</span>
                  <strong>{draftSettings.vertical} mm</strong>
                  <input
                    id="floor-preview-min-gap-y"
                    type="range"
                    min="0"
                    max="16"
                    step="1"
                    value={draftSettings.vertical}
                    onInput={event => handleSettingChange('vertical', Number(event.target.value))}
                    onChange={event => handleSettingChange('vertical', Number(event.target.value))}
                  />
                </label>

                <label className="floor-export-modal__field" htmlFor="floor-preview-center-aisle-gap">
                  <span>中間特別間隔</span>
                  <strong>{draftSettings.centerAisleGap} mm</strong>
                  <input
                    id="floor-preview-center-aisle-gap"
                    type="range"
                    min="0"
                    max="30"
                    step="1"
                    value={draftSettings.centerAisleGap}
                    onInput={event => handleSettingChange('centerAisleGap', Number(event.target.value))}
                    onChange={event => handleSettingChange('centerAisleGap', Number(event.target.value))}
                  />
                </label>
              </div>
            )}

            <label className="floor-export-modal__field" htmlFor="floor-preview-name-font-scale">
              <span>姓名字體大小</span>
              <strong>{Math.round(draftSettings.guestNameFontScale * 100)}%</strong>
              <input
                id="floor-preview-name-font-scale"
                type="range"
                min="0.7"
                max="1.8"
                step="0.1"
                value={draftSettings.guestNameFontScale}
                onInput={event => handleSettingChange('guestNameFontScale', Number(event.target.value))}
                onChange={event => handleSettingChange('guestNameFontScale', Number(event.target.value))}
              />
            </label>

            <label className="floor-export-modal__field" htmlFor="floor-preview-content-offset-y">
              <span>桌子垂直偏移</span>
              <strong>{draftSettings.contentOffsetY} mm</strong>
              <input
                id="floor-preview-content-offset-y"
                type="range"
                min="0"
                max="40"
                step="1"
                value={draftSettings.contentOffsetY}
                onInput={event => handleSettingChange('contentOffsetY', Number(event.target.value))}
                onChange={event => handleSettingChange('contentOffsetY', Number(event.target.value))}
              />
            </label>

            <label className="floor-export-modal__toggle" htmlFor="floor-preview-show-table-occupancy">
              <input
                id="floor-preview-show-table-occupancy"
                type="checkbox"
                checked={draftSettings.showTableOccupancy}
                onChange={event => handleSettingChange('showTableOccupancy', event.target.checked)}
              />
              <span>
                <strong>顯示各桌人數</strong>
                <small>取消勾選後，桌次名稱會置中。</small>
              </span>
            </label>
            <p className={isStale ? 'floor-export-modal__hint floor-export-modal__hint--stale' : 'floor-export-modal__hint'}>
              {helperText}
            </p>

            <button className="btn btn-secondary" type="button" onClick={handleGeneratePreview} data-tour="floor-preview-generate">
              產生預覽
            </button>

            {preview && (
              <div className="floor-export-modal__manual-adjust" aria-label="版面位置微調">
                <div className="floor-export-modal__manual-adjust-section">
                  <strong>姓名位置微調</strong>
                  <span>直接拖曳預覽圖上的姓名框，可移到列印日期下方約 2mm；匯出會使用調整後的位置。</span>
                  <small>已手動調整 {labelOverrideCount} 個姓名</small>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={handleResetLabelOverrides}
                    disabled={labelOverrideCount === 0}
                  >
                    重設姓名位置
                  </button>
                </div>

                {preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID && (
                  <div className="floor-export-modal__manual-adjust-section">
                    <strong>桌子位置微調</strong>
                    <span>直接拖曳預覽圖上的桌子；桌子仍限制在內容區內，匯出會使用調整後的位置。</span>
                    <small>已手動調整 {tableOverrideCount} 張桌子</small>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={handleResetTableOverrides}
                      disabled={tableOverrideCount === 0}
                    >
                      重設桌子位置
                    </button>
                  </div>
                )}

                <div className="floor-export-modal__manual-adjust-section">
                  <strong>場地物件位置微調</strong>
                  <span>直接拖曳預覽圖上的場地物件（灰色區塊），可移到列印日期下方約 2mm；匯出會使用調整後的位置。</span>
                  <small>已手動調整 {venueOverrideCount} 個物件</small>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={handleResetVenueOverrides}
                    disabled={venueOverrideCount === 0}
                  >
                    重設物件位置
                  </button>
                </div>
              </div>
            )}

            {model && (
              <div className="floor-export-modal__metrics" aria-label="預覽解析結果">
                <span>
                  <small>排列模式</small>
                  <strong>{formatLayoutMode(model.layoutMode)}</strong>
                </span>
                <span>
                  <small>設定左右間距</small>
                  <strong>{preview.settings.horizontal} mm</strong>
                </span>
                <span>
                  <small>實際左右間距</small>
                  <strong>{spacingMetrics?.minimumHorizontalTableGapMm ?? '-'} mm</strong>
                </span>
                <span>
                  <small>設定上下間距</small>
                  <strong>{preview.settings.vertical} mm</strong>
                </span>
                <span>
                  <small>實際上下間距</small>
                  <strong>{spacingMetrics?.minimumVerticalTableGapMm ?? '-'} mm</strong>
                </span>
                <span>
                  <small>桌子直徑</small>
                  <strong>{tableDiameter ?? '-'} mm</strong>
                </span>
                <span>
                  <small>姓名碰撞</small>
                  <strong>{spacingMetrics?.collisionCount ?? 0}</strong>
                </span>
                <span>
                  <small>姓名字體大小</small>
                  <strong>{Math.round(preview.settings.guestNameFontScale * 100)}%</strong>
                </span>
                <span>
                  <small>桌次人數</small>
                  <strong>{preview.settings.showTableOccupancy ? '顯示' : '隱藏'}</strong>
                </span>
                <span>
                  <small>桌子垂直偏移</small>
                  <strong>{model?.effectiveContentOffsetY ?? preview.settings.contentOffsetY} mm</strong>
                </span>
                {preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID && (
                  <span>
                    <small>中間特別間隔</small>
                    <strong>{preview.settings.centerAisleGap} mm</strong>
                  </span>
                )}
              </div>
            )}

            {hasWarnings && (
              <div className="floor-export-modal__risk" role="status" aria-label="匯出版面風險">
                <div className="floor-export-modal__risk-head">
                  <strong>匯出前請確認</strong>
                  <span>
                    {model.layoutMode === LAYOUT_MODE_ALIGNED_GRID
                      ? '目前已依據設定調整，仍有距離或姓名標註風險。'
                      : '目前保留原有桌距，系統不會自動改成依據設定調整。'}
                  </span>
                </div>
                <dl className="floor-export-modal__risk-metrics" aria-label="風險數據">
                  <div>
                    <dt>模式</dt>
                    <dd>{formatLayoutMode(model.layoutMode)}</dd>
                  </div>
                  <div>
                    <dt>姓名碰撞</dt>
                    <dd>{spacingMetrics?.collisionCount ?? 0}</dd>
                  </div>
                  <div>
                    <dt>最小桌距</dt>
                    <dd>{formatMm(spacingMetrics?.minimumTableGapMm)}</dd>
                  </div>
                </dl>
                <ul className="floor-export-modal__risk-list">
                  {model.warnings.map(warning => (
                    <li key={warning.code}>{warning.message}</li>
                  ))}
                </ul>
                <p>
                  保留原有桌距會維持互動畫布比例；依據設定調整會重新整理桌距與欄列，必須由你明確選擇。
                </p>
              </div>
            )}
          </aside>

          <section className="floor-export-modal__preview" aria-label="桌次圖預覽">
            {preview ? (
              <>
                <div className="floor-export-modal__preview-toolbar">
                  <p className="floor-export-modal__preview-hint">
                    {preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
                      ? '姓名、場地物件、桌子可以用滑鼠移動，匯出會套用調整後的位置'
                      : '姓名與場地物件可拖到列印日期下方約 2mm；保留原有桌距時，桌子位置沿用互動畫布比例。'}
                  </p>
                  <div className="floor-export-modal__zoom-controls" aria-label="預覽圖縮放控制">
                    <button
                      type="button"
                      onClick={() => changePreviewZoom(-PREVIEW_ZOOM_STEP)}
                      disabled={previewZoom <= PREVIEW_ZOOM_MIN}
                      aria-label="縮小預覽圖"
                    >
                      －
                    </button>
                    <output aria-label="目前預覽圖縮放比例">{Math.round(previewZoom * 100)}%</output>
                    <button
                      type="button"
                      onClick={() => changePreviewZoom(PREVIEW_ZOOM_STEP)}
                      disabled={previewZoom >= PREVIEW_ZOOM_MAX}
                      aria-label="放大預覽圖"
                    >
                      ＋
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(1)}
                      disabled={previewZoom === 1}
                    >
                      重置
                    </button>
                  </div>
                </div>
                <div
                  ref={previewPaperRef}
                  className={buildPreviewPaperClassName(activeDrag, tableDragEnabled)}
                  style={{ '--floor-preview-zoom': previewZoom }}
                  onPointerDown={handlePreviewPointerDown}
                  onPointerMove={handlePreviewPointerMove}
                  onPointerUp={handlePreviewPointerEnd}
                  onPointerCancel={handlePreviewPointerEnd}
                  dangerouslySetInnerHTML={{ __html: preview.artifact.svg }}
                />
              </>
            ) : (
              <div className="floor-export-modal__empty">
                <strong>尚未產生預覽</strong>
                <span>設定預覽選項後按「產生預覽」，這裡才會顯示實際輸出。</span>
              </div>
            )}
          </section>
        </div>

        <footer className="floor-export-modal__footer">
          <button className="btn btn-secondary" type="button" onClick={hasWarnings ? handleReturnToAdjust : onClose}>
            {hasWarnings ? '返回調整' : '取消'}
          </button>
          <button className="btn btn-primary" type="button" onClick={handleExport} disabled={!canExport} data-tour="floor-preview-download">
            {isExporting ? '處理中…' : !preview ? '請點選產生預覽' : hasWarnings ? `仍要${exportConfig.actionLabel}` : exportConfig.actionLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}

function getManualAdjustmentFrame(layoutModel) {
  return layoutModel?.manualAdjustmentFrame ?? layoutModel?.contentFrame;
}

function findSeatLabel(layoutModel, guestId) {
  if (!guestId) return null;

  return (layoutModel?.tables ?? [])
    .flatMap(table => table.seatLabels ?? [])
    .find(label => label.guestId === guestId) ?? null;
}

function findVenueElementBox(layoutModel, venueId) {
  if (!venueId) return null;

  const element = (layoutModel?.venueElements ?? []).find(el => el.id === venueId);
  return element?.printBox ?? null;
}

function findTableBox(layoutModel, tableId) {
  if (!tableId) return null;

  const table = (layoutModel?.tables ?? []).find(item => item.id === tableId);
  const position = table?.printPosition;
  if (!position) return null;

  const radius = Number.isFinite(position.seatOrbitRadius)
    ? position.seatOrbitRadius
    : position.radius;
  const diameter = radius * 2;

  return {
    x: position.centerX - radius,
    y: position.centerY - radius,
    width: diameter,
    height: diameter,
  };
}

function buildPreviewPaperClassName(activeDrag, tableDragEnabled) {
  return [
    'floor-export-modal__paper',
    tableDragEnabled ? 'floor-export-modal__paper--table-draggable' : '',
    activeDrag ? 'is-dragging-preview' : '',
    activeDrag ? `is-dragging-${activeDrag.type}` : '',
  ].filter(Boolean).join(' ');
}

function getSvgPointFromEvent(event, container) {
  const svg = container?.querySelector('svg');
  if (!svg) return null;

  const rect = svg.getBoundingClientRect();
  const viewBox = svg.viewBox?.baseVal;
  if (!rect.width || !rect.height || !viewBox?.width || !viewBox?.height) return null;

  return {
    x: roundPreviewPoint(viewBox.x + (event.clientX - rect.left) * (viewBox.width / rect.width)),
    y: roundPreviewPoint(viewBox.y + (event.clientY - rect.top) * (viewBox.height / rect.height)),
  };
}

function clampOverridePoint(point, sourceBox, frame) {
  const safeFrame = frame ?? { x: 0, y: 0, width: 210, height: 297 };
  const width = Number.isFinite(sourceBox?.width) ? sourceBox.width : 0;
  const height = Number.isFinite(sourceBox?.height) ? sourceBox.height : 0;

  return {
    x: roundPreviewPoint(clamp(
      point.x,
      safeFrame.x,
      safeFrame.x + safeFrame.width - width
    )),
    y: roundPreviewPoint(clamp(
      point.y,
      safeFrame.y,
      safeFrame.y + safeFrame.height - height
    )),
  };
}

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function clampPreviewZoom(value) {
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, value));
}

function roundPreviewPoint(value) {
  return Math.round(Number(value ?? 0) * 1000) / 1000;
}

function formatLayoutMode(layoutMode) {
  if (layoutMode === LAYOUT_MODE_ALIGNED_GRID) return '依據設定調整';
  return '保留原有桌距';
}

function formatMm(value) {
  return Number.isFinite(value) ? `${Math.round(value * 10) / 10} mm` : '-';
}

function triggerDownload(url, filename) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
