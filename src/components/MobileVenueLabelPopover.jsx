import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import { resolveAnchoredPopoverLayout } from '../utils/anchoredPopover';
import './MobileVenueLabelPopover.css';

function sameLayout(current, next) {
  return current?.left === next.left
    && current?.top === next.top
    && current?.placement === next.placement
    && current?.arrowOffset === next.arrowOffset;
}

function getVisualViewportRect() {
  const visualViewport = window.visualViewport;
  const left = visualViewport?.offsetLeft ?? 0;
  const top = visualViewport?.offsetTop ?? 0;
  const width = visualViewport?.width ?? window.innerWidth;
  const height = visualViewport?.height ?? window.innerHeight;

  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

function intersectRects(first, second) {
  const left = Math.max(first.left, second.left);
  const top = Math.max(first.top, second.top);
  const right = Math.min(first.right, second.right);
  const bottom = Math.min(first.bottom, second.bottom);

  if (right <= left || bottom <= top) return null;
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export default function MobileVenueLabelPopover({
  anchorElement,
  inputRef,
  name,
  fontSize,
  minFontSize,
  maxFontSize,
  onNameChange,
  onFontSizeChange,
  onSave,
  onCancel,
}) {
  const layerRef = useRef(null);
  const dialogRef = useRef(null);
  const composingRef = useRef(false);
  const [layout, setLayout] = useState(null);

  useDialogFocusScope({
    containerRef: dialogRef,
    initialFocusRef: inputRef,
    onClose: onCancel,
  });

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => inputRef.current?.select());
    return () => window.cancelAnimationFrame(frame);
  }, [inputRef]);

  const measure = useCallback(() => {
    const layer = layerRef.current;
    const dialog = dialogRef.current;
    if (!(anchorElement instanceof HTMLElement) || !layer || !dialog) return;

    const layerRect = layer.getBoundingClientRect();
    const visibleRect = intersectRects(layerRect, getVisualViewportRect());
    if (!visibleRect) return;

    const dialogRect = dialog.getBoundingClientRect();
    const resolved = resolveAnchoredPopoverLayout({
      anchorRect: anchorElement.getBoundingClientRect(),
      popoverSize: { width: dialogRect.width, height: dialogRect.height },
      viewportRect: visibleRect,
    });
    const next = {
      ...resolved,
      left: resolved.left - layerRect.left,
      top: resolved.top - layerRect.top,
    };

    setLayout(current => sameLayout(current, next) ? current : next);
  }, [anchorElement]);

  useLayoutEffect(() => {
    let frame = 0;
    const scheduleMeasure = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    scheduleMeasure();
    const visualViewport = window.visualViewport;
    const viewportElement = anchorElement instanceof HTMLElement
      ? anchorElement.closest('.floor-plan__viewport')
      : null;
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(scheduleMeasure);

    if (anchorElement instanceof HTMLElement) observer?.observe(anchorElement);
    if (layerRef.current) observer?.observe(layerRef.current);
    if (dialogRef.current) observer?.observe(dialogRef.current);

    visualViewport?.addEventListener('resize', scheduleMeasure);
    visualViewport?.addEventListener('scroll', scheduleMeasure);
    viewportElement?.addEventListener('scroll', scheduleMeasure);
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('orientationchange', scheduleMeasure);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer?.disconnect();
      visualViewport?.removeEventListener('resize', scheduleMeasure);
      visualViewport?.removeEventListener('scroll', scheduleMeasure);
      viewportElement?.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('orientationchange', scheduleMeasure);
    };
  }, [anchorElement, measure]);

  const handleBackdropClick = (event) => {
    if (!dialogRef.current?.contains(event.target)) onCancel();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!composingRef.current) onSave();
  };

  const handleKeyDown = (event) => {
    if (!event.nativeEvent?.isComposing) return;
    event.stopPropagation();
    if (event.key === 'Enter' || event.key === 'Escape') event.preventDefault();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="mobile-venue-label-popover"
      role="presentation"
      data-mobile-modal="true"
      onClick={handleBackdropClick}
    >
      <div ref={layerRef} className="mobile-venue-label-popover__viewport">
        <div
          ref={dialogRef}
          className="mobile-venue-label-popover__panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-venue-label-popover-title"
          aria-describedby="mobile-venue-label-popover-description"
          tabIndex={-1}
          data-placement={layout?.placement ?? 'above'}
          style={{
            left: layout ? String(layout.left) + 'px' : '12px',
            top: layout ? String(layout.top) + 'px' : '12px',
            visibility: layout ? 'visible' : 'hidden',
            '--mobile-venue-label-arrow-offset': layout
              ? String(layout.arrowOffset) + 'px'
              : '50%',
          }}
          onPointerDown={event => event.stopPropagation()}
        >
          <form className="mobile-venue-label-popover__form" onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
            <header className="mobile-venue-label-popover__header">
              <div>
                <span>場地物件</span>
                <h2 id="mobile-venue-label-popover-title">修改物件名稱</h2>
              </div>
              <output aria-live="polite">{fontSize} px</output>
            </header>

            <label className="mobile-venue-label-popover__field">
              <span>物件名稱</span>
              <input
                ref={inputRef}
                type="text"
                value={name}
                onChange={event => onNameChange(event.target.value)}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={() => {
                  composingRef.current = false;
                }}
                maxLength={24}
                enterKeyHint="done"
                autoComplete="off"
                aria-describedby="mobile-venue-label-popover-description"
              />
              <small id="mobile-venue-label-popover-description">
                <span>留空可隱藏名稱</span>
                <span>{name.length}/24</span>
              </small>
            </label>

            <fieldset className="mobile-venue-label-popover__font-field">
              <legend>文字大小</legend>
              <div className="mobile-venue-label-popover__font-control">
                <input
                  type="range"
                  min={minFontSize}
                  max={maxFontSize}
                  step="1"
                  value={fontSize}
                  onChange={event => onFontSizeChange(event.target.value)}
                  aria-label="場地物件標題文字大小"
                  aria-valuetext={fontSize + ' 像素'}
                />
                <label className="mobile-venue-label-popover__number">
                  <span className="mobile-venue-label-popover__sr-only">文字大小數值</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={minFontSize}
                    max={maxFontSize}
                    step="1"
                    value={fontSize}
                    onChange={event => onFontSizeChange(event.target.value)}
                    aria-label="場地物件標題文字大小數值"
                  />
                  <span aria-hidden="true">px</span>
                </label>
              </div>
            </fieldset>

            <footer className="mobile-venue-label-popover__actions">
              <button type="button" className="mobile-venue-label-popover__cancel" onClick={onCancel}>
                取消
              </button>
              <button type="submit" className="mobile-venue-label-popover__save">
                儲存
              </button>
            </footer>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
}

