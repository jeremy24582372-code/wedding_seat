import { useState, useCallback, useEffect, useRef } from 'react';
import './CanvasSettingsModal.css';
import {
  CANVAS_PRESETS,
  DEFAULT_CANVAS_WIDTH,
  DEFAULT_CANVAS_HEIGHT,
  MIN_CANVAS_SIZE,
  MAX_CANVAS_SIZE,
} from '../utils/constants';

/**
 * CanvasSettingsModal — lets the user pick a canvas size from presets
 * or enter a custom width × height for the seating floor plan.
 *
 * @param {{ canvasWidth: number, canvasHeight: number }} settings - current values
 * @param {(updater: (prev) => next) => void} onSettingsChange - workspace settings updater
 * @param {() => void} onClose
 */
export default function CanvasSettingsModal({ settings, onSettingsChange, onClose }) {
  const [width, setWidth] = useState(settings.canvasWidth ?? DEFAULT_CANVAS_WIDTH);
  const [height, setHeight] = useState(settings.canvasHeight ?? DEFAULT_CANVAS_HEIGHT);
  const backdropRef = useRef(null);

  // Determine which preset (if any) matches the current draft
  const activePreset = CANVAS_PRESETS.find(
    p => p.width === width && p.height === height,
  );

  const selectPreset = useCallback((preset) => {
    setWidth(preset.width);
    setHeight(preset.height);
  }, []);

  const clamp = (value) => {
    const num = parseInt(value, 10);
    if (Number.isNaN(num)) return MIN_CANVAS_SIZE;
    return Math.min(MAX_CANVAS_SIZE, Math.max(MIN_CANVAS_SIZE, num));
  };

  const handleApply = useCallback(() => {
    const clampedWidth = clamp(width);
    const clampedHeight = clamp(height);
    onSettingsChange(current => ({
      ...current,
      canvasWidth: clampedWidth,
      canvasHeight: clampedHeight,
    }));
    onClose();
  }, [width, height, onSettingsChange, onClose]);

  const handleReset = useCallback(() => {
    setWidth(DEFAULT_CANVAS_WIDTH);
    setHeight(DEFAULT_CANVAS_HEIGHT);
  }, []);

  // Close on backdrop click
  const handleBackdropClick = useCallback((e) => {
    if (e.target === backdropRef.current) onClose();
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const RATIO_PREVIEW_MAX = 40; // px — max dimension for ratio preview squares

  return (
    <div
      className="modal-backdrop canvas-settings"
      ref={backdropRef}
      onClick={handleBackdropClick}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="canvas-settings-title">
        {/* Header */}
        <div className="modal__header">
          <h2 className="modal__title" id="canvas-settings-title">畫布大小設定</h2>
          <button className="modal__close" onClick={onClose} aria-label="關閉">✕</button>
        </div>

        {/* Body */}
        <div className="canvas-settings__body">
          {/* Presets */}
          <section>
            <div className="canvas-settings__section-label">列印預設</div>
            <div className="canvas-settings__presets">
              {CANVAS_PRESETS.map(preset => {
                const isActive = activePreset?.id === preset.id;
                // Compute ratio preview dimensions
                const aspect = preset.width / preset.height;
                const previewW = aspect >= 1
                  ? RATIO_PREVIEW_MAX
                  : Math.round(RATIO_PREVIEW_MAX * aspect);
                const previewH = aspect >= 1
                  ? Math.round(RATIO_PREVIEW_MAX / aspect)
                  : RATIO_PREVIEW_MAX;

                return (
                  <button
                    key={preset.id}
                    className={`canvas-settings__preset${isActive ? ' canvas-settings__preset--active' : ''}`}
                    onClick={() => selectPreset(preset)}
                    type="button"
                    aria-pressed={isActive}
                    title={`${preset.label} — ${preset.width} × ${preset.height} px`}
                  >
                    <div
                      className="canvas-settings__ratio-preview"
                      style={{ width: previewW, height: previewH }}
                      aria-hidden="true"
                    />
                    <span className="canvas-settings__preset-label">{preset.label}</span>
                    <span className="canvas-settings__preset-desc">{preset.description}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Custom */}
          <section className="canvas-settings__custom">
            <div className="canvas-settings__section-label">自訂尺寸</div>
            <div className="canvas-settings__inputs">
              <div className="canvas-settings__dim-field">
                <label className="canvas-settings__dim-label" htmlFor="canvas-width">寬度</label>
                <input
                  id="canvas-width"
                  className="canvas-settings__dim-input"
                  type="number"
                  value={width}
                  onChange={e => setWidth(parseInt(e.target.value, 10) || MIN_CANVAS_SIZE)}
                  min={MIN_CANVAS_SIZE}
                  max={MAX_CANVAS_SIZE}
                  step={50}
                  aria-label="畫布寬度 (px)"
                />
              </div>
              <span className="canvas-settings__dim-sep">×</span>
              <div className="canvas-settings__dim-field">
                <label className="canvas-settings__dim-label" htmlFor="canvas-height">高度</label>
                <input
                  id="canvas-height"
                  className="canvas-settings__dim-input"
                  type="number"
                  value={height}
                  onChange={e => setHeight(parseInt(e.target.value, 10) || MIN_CANVAS_SIZE)}
                  min={MIN_CANVAS_SIZE}
                  max={MAX_CANVAS_SIZE}
                  step={50}
                  aria-label="畫布高度 (px)"
                />
              </div>
              <span className="canvas-settings__dim-unit">px</span>
            </div>
            <div className="canvas-settings__current">
              目前設定：
              <span className="canvas-settings__current-value">
                {settings.canvasWidth} × {settings.canvasHeight}
              </span>
              {activePreset && (
                <span>（{activePreset.label}）</span>
              )}
            </div>
          </section>
        </div>

        {/* Actions */}
        <div className="canvas-settings__actions">
          <button
            className="btn btn-secondary"
            onClick={handleReset}
            type="button"
            title={`重置為預設值 ${DEFAULT_CANVAS_WIDTH} × ${DEFAULT_CANVAS_HEIGHT}`}
          >
            重置預設
          </button>
          <div className="canvas-settings__actions-right">
            <button className="btn btn-secondary" onClick={onClose} type="button">
              取消
            </button>
            <button className="btn btn-primary" onClick={handleApply} type="button">
              套用
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
