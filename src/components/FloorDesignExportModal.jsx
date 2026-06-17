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

const DEFAULT_PREVIEW_SETTINGS = {
  layoutMode: LAYOUT_MODE_ALIGNED_GRID,
  horizontal: 31,
  vertical: 16,
  guestNameFontScale: 1.4,
  showTableOccupancy: true,
};

export default function FloorDesignExportModal({ state, mode = 'pdf', onClose }) {
  const exportConfig = EXPORT_MODE[mode] ?? EXPORT_MODE.pdf;
  const settingsRef = useRef(null);
  const [draftSettings, setDraftSettings] = useState(DEFAULT_PREVIEW_SETTINGS);
  const [preview, setPreview] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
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

  const handleGeneratePreview = () => {
    try {
      const date = new Date();
      const artifact = buildFloorDesignSvgExport(state, {
        date,
        floorDesign: {
          layoutMode: draftSettings.layoutMode,
          minHorizontalTableGapMm: draftSettings.horizontal,
          minVerticalTableGapMm: draftSettings.vertical,
          guestNameFontScale: draftSettings.guestNameFontScale,
          showTableOccupancy: draftSettings.showTableOccupancy,
        },
      });
      setPreview({
        artifact,
        date,
        settings: { ...draftSettings },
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
                  <small>依互動畫布比例輸出，間距只用來提示風險。</small>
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
                  <small>依左右、上下間距重新整理輸出桌距。</small>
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
              <div
                className="floor-export-modal__paper"
                dangerouslySetInnerHTML={{ __html: preview.artifact.svg }}
              />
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
