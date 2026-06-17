import { useMemo, useRef, useState } from 'react';
import {
  buildFloorDesignSvgExport,
  createFloorDesignSvgBlob,
  renderFloorDesignPngBlob,
} from '../utils/floorDesignImageExport';
import { buildWeddingFloorPrintHTML } from '../utils/floorPrintHTMLBuilder';
import { openPrintDocument } from '../utils/printWindow';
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

const DEFAULT_PREVIEW_SETTINGS = {
  layoutMode: LAYOUT_MODE_ALIGNED_GRID,
  horizontal: 31,
  vertical: 16,
  guestNameFontScale: 1.4,
  showTableOccupancy: true,
};

const LABEL_OVERRIDE_STORAGE_PREFIX = 'wedding-floor-label-overrides:';

export default function FloorDesignExportModal({ state, mode = 'pdf', onClose }) {
  const exportConfig = EXPORT_MODE[mode] ?? EXPORT_MODE.pdf;
  const settingsRef = useRef(null);
  const previewPaperRef = useRef(null);
  const [draftSettings, setDraftSettings] = useState(DEFAULT_PREVIEW_SETTINGS);
  const [preview, setPreview] = useState(null);
  const [labelOverrides, setLabelOverrides] = useState({});
  const [activeDrag, setActiveDrag] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
  const labelOverrideCount = Object.keys(labelOverrides).length;
  const isStale = preview && (
    preview.settings.layoutMode !== draftSettings.layoutMode ||
    preview.settings.horizontal !== draftSettings.horizontal ||
    preview.settings.vertical !== draftSettings.vertical ||
    preview.settings.guestNameFontScale !== draftSettings.guestNameFontScale ||
    preview.settings.showTableOccupancy !== draftSettings.showTableOccupancy
  );
  const canExport = preview && !isStale && !isExporting;
  const model = preview?.artifact.layoutModel ?? null;
  const hasWarnings = (model?.warnings?.length ?? 0) > 0;
  const spacingMetrics = model?.spacingMetrics ?? null;
  const tableDiameter = model?.tables?.[0]?.printPosition?.seatOrbitRadius != null
    ? Math.round(model.tables[0].printPosition.seatOrbitRadius * 2 * 100) / 100
    : (model?.tables?.[0]?.printPosition?.diameter ?? null);

  const helperText = useMemo(() => {
    if (!preview) {
      return draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
        ? '依據設定調整會重新整理輸出桌距，但不會修改互動畫布位置。'
        : '保留原有桌距會依互動畫布比例輸出；間距設定只作為匯出風險門檻。';
    }
    if (isStale) return '預覽設定已變更，請重新產生預覽；下載與列印會等到預覽更新後才開放。';
    return preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
      ? '目前預覽已依據設定調整桌距；互動畫布位置不會被修改。'
      : '目前預覽已保留原有桌距；間距設定作為警示門檻，不會重新排列桌位。';
  }, [draftSettings.layoutMode, isStale, preview]);

  const buildFloorDesignOptions = (settings, overrides = {}) => ({
    layoutMode: settings.layoutMode,
    minHorizontalTableGapMm: settings.horizontal,
    minVerticalTableGapMm: settings.vertical,
    guestNameFontScale: settings.guestNameFontScale,
    showTableOccupancy: settings.showTableOccupancy,
    labelOverrides: overrides,
  });

  const buildArtifact = (date, settings, overrides = {}) => buildFloorDesignSvgExport(state, {
    date,
    floorDesign: buildFloorDesignOptions(settings, overrides),
  });

  const applyLabelOverrides = overrides => {
    const normalized = normalizeLabelOverrides(overrides);
    setLabelOverrides(normalized);
    setPreview(current => {
      if (!current) return current;

      persistLabelOverrides(current.storageKey, normalized);
      return {
        ...current,
        artifact: buildArtifact(current.date, current.settings, normalized),
      };
    });
  };

  const handleGeneratePreview = () => {
    try {
      const date = new Date();
      const baseArtifact = buildArtifact(date, draftSettings);
      const storageKey = buildLabelOverrideStorageKey(
        baseArtifact.layoutModel.baseLayoutSignature ?? baseArtifact.layoutModel.layoutSignature
      );
      const storedOverrides = readLabelOverrides(storageKey);
      const artifact = Object.keys(storedOverrides).length > 0
        ? buildArtifact(date, draftSettings, storedOverrides)
        : baseArtifact;

      setLabelOverrides(storedOverrides);
      setPreview({
        artifact,
        date,
        settings: { ...draftSettings },
        storageKey,
      });
    } catch (err) {
      console.error('[FloorDesignExportModal] preview failed:', err);
      alert('桌次圖預覽產生失敗，請稍後再試');
    }
  };

  const handleSettingChange = (setting, value) => {
    setDraftSettings(current => ({
      ...current,
      [setting]: value,
    }));
  };

  const handleExport = async () => {
    if (!canExport) return;

    setIsExporting(true);
    try {
      const options = {
        date: preview.date,
        floorDesignLayoutModel: preview.artifact.layoutModel,
        floorDesign: {
          layoutMode: preview.settings.layoutMode,
          minHorizontalTableGapMm: preview.settings.horizontal,
          minVerticalTableGapMm: preview.settings.vertical,
          guestNameFontScale: preview.settings.guestNameFontScale,
          showTableOccupancy: preview.settings.showTableOccupancy,
          labelOverrides,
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
        const blob = await renderFloorDesignPngBlob(preview.artifact.svg);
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

    const labelNode = event.target instanceof Element
      ? event.target.closest('.wfp-seat-label')
      : null;
    if (!labelNode) return;

    const guestId = labelNode.getAttribute('data-guest-id');
    const label = findSeatLabel(preview.artifact.layoutModel, guestId);
    const point = getSvgPointFromEvent(event, previewPaperRef.current);
    if (!guestId || !label || !point) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setActiveDrag({
      guestId,
      pointerId: event.pointerId,
      offsetX: point.x - label.labelBox.x,
      offsetY: point.y - label.labelBox.y,
    });
  };

  const handlePreviewPointerMove = event => {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId || !preview || isStale) return;

    const point = getSvgPointFromEvent(event, previewPaperRef.current);
    const label = findSeatLabel(preview.artifact.layoutModel, activeDrag.guestId);
    if (!point) return;

    event.preventDefault();
    const nextPoint = clampLabelOverridePoint(
      {
        x: point.x - activeDrag.offsetX,
        y: point.y - activeDrag.offsetY,
      },
      label?.labelBox,
      preview.artifact.layoutModel?.contentFrame
    );
    applyLabelOverrides({
      ...labelOverrides,
      [activeDrag.guestId]: nextPoint,
    });
  };

  const handlePreviewPointerEnd = event => {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;

    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setActiveDrag(null);
  };

  const handleResetLabelOverrides = () => {
    setActiveDrag(null);
    applyLabelOverrides({});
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
          <button className="btn btn-ghost" type="button" onClick={onClose} aria-label="關閉桌次圖預覽">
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

            <label className="floor-export-modal__field" htmlFor="floor-preview-name-font-scale">
              <span>姓名字體大小</span>
              <strong>{Math.round(draftSettings.guestNameFontScale * 100)}%</strong>
              <input
                id="floor-preview-name-font-scale"
                type="range"
                min="0.7"
                max="1.4"
                step="0.05"
                value={draftSettings.guestNameFontScale}
                onInput={event => handleSettingChange('guestNameFontScale', Number(event.target.value))}
                onChange={event => handleSettingChange('guestNameFontScale', Number(event.target.value))}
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

            <button className="btn btn-secondary" type="button" onClick={handleGeneratePreview}>
              產生預覽
            </button>

            {preview && (
              <div className="floor-export-modal__manual-adjust" aria-label="姓名位置微調">
                <div>
                  <strong>姓名位置微調</strong>
                  <span>直接拖曳預覽圖上的姓名框，匯出會使用調整後的位置。</span>
                </div>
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
                <div
                  ref={previewPaperRef}
                  className={activeDrag ? 'floor-export-modal__paper is-dragging-label' : 'floor-export-modal__paper'}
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
          <button className="btn btn-primary" type="button" onClick={handleExport} disabled={!canExport}>
            {isExporting ? '處理中…' : hasWarnings ? `仍要${exportConfig.actionLabel}` : exportConfig.actionLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}

function findSeatLabel(layoutModel, guestId) {
  if (!guestId) return null;

  return (layoutModel?.tables ?? [])
    .flatMap(table => table.seatLabels ?? [])
    .find(label => label.guestId === guestId) ?? null;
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

function buildLabelOverrideStorageKey(baseLayoutSignature = '') {
  return `${LABEL_OVERRIDE_STORAGE_PREFIX}${hashString(baseLayoutSignature)}`;
}

function hashString(value) {
  let hash = 5381;
  const text = String(value ?? '');

  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }

  return hash.toString(36);
}

function normalizeLabelOverrides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter(([guestId, point]) =>
        typeof guestId === 'string' &&
        guestId.trim() &&
        point &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.y)
      )
      .map(([guestId, point]) => [
        guestId,
        {
          x: roundPreviewPoint(point.x),
          y: roundPreviewPoint(point.y),
        },
      ])
  );
}

function readLabelOverrides(storageKey) {
  try {
    if (!storageKey || typeof localStorage === 'undefined') return {};
    return normalizeLabelOverrides(JSON.parse(localStorage.getItem(storageKey) || '{}'));
  } catch {
    return {};
  }
}

function persistLabelOverrides(storageKey, overrides) {
  try {
    if (!storageKey || typeof localStorage === 'undefined') return;
    const normalized = normalizeLabelOverrides(overrides);
    if (Object.keys(normalized).length === 0) {
      localStorage.removeItem(storageKey);
      return;
    }
    localStorage.setItem(storageKey, JSON.stringify(normalized));
  } catch {
    // Manual label positions are a local convenience; export remains usable without storage.
  }
}

function clampLabelOverridePoint(point, labelBox, frame) {
  const safeFrame = frame ?? { x: 0, y: 0, width: 210, height: 297 };
  const width = Number.isFinite(labelBox?.width) ? labelBox.width : 0;
  const height = Number.isFinite(labelBox?.height) ? labelBox.height : 0;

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
