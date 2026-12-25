/**
 * Geometry for the floor plan's "show everything" view. Boxes are in canvas units;
 * the viewport and its insets are in screen pixels.
 */
const SCREEN_PADDING = 12;
const OVERLAY_GAP = 4;

/** The axis-aligned box around a rectangle rotated about its centre. */
export function getRotatedBox({ x, y, width, height, rotation = 0 }) {
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const rotatedWidth = width * cos + height * sin;
  const rotatedHeight = width * sin + height * cos;
  return {
    x: x + (width - rotatedWidth) / 2,
    y: y + (height - rotatedHeight) / 2,
    width: rotatedWidth,
    height: rotatedHeight,
  };
}

/** Zoom and scroll that put every box inside a `width` × `height` area, or null. */
export function computeFitView({ boxes, width, height, minZoom, maxZoom }) {
  if (!boxes?.length || !(width > 0) || !(height > 0)) return null;
  const left = Math.min(...boxes.map(box => box.x));
  const top = Math.min(...boxes.map(box => box.y));
  const right = Math.max(...boxes.map(box => box.x + box.width));
  const bottom = Math.max(...boxes.map(box => box.y + box.height));
  const fitZoom = Math.min(
    (width - SCREEN_PADDING * 2) / (right - left),
    (height - SCREEN_PADDING * 2) / (bottom - top),
  );
  const zoom = Math.min(maxZoom, Math.max(minZoom, fitZoom));
  return {
    zoom,
    scrollLeft: Math.max(0, ((left + right) / 2) * zoom - width / 2),
    scrollTop: Math.max(0, ((top + bottom) / 2) * zoom - height / 2),
  };
}

/**
 * How much of the viewport the floating toolbars cover: the help/history bar (and
 * the mobile controls button) along the top, the desktop control column on the right.
 * `current` is the inset the viewport is already shifted by.
 */
export function measureViewportArea(viewport, current = { top: 0, right: 0 }) {
  const root = viewport.closest?.('.floor-plan');
  // Desktop layouts scroll the whole workspace; measure from its top.
  for (let node = viewport.parentElement; node; node = node.parentElement) {
    if (node.scrollTop > 0) node.scrollTop = 0;
  }
  const rect = viewport.getBoundingClientRect?.();
  if (!root || !rect) {
    return { width: viewport.clientWidth, height: viewport.clientHeight, inset: { top: 0, right: 0 } };
  }

  const box = selector => {
    const found = root.querySelector(selector)?.getBoundingClientRect();
    return found && found.width > 0 && found.height > 0 ? found : null;
  };
  const top = rect.top - current.top;
  const fullWidth = viewport.clientWidth + current.right;
  const overlayBottom = Math.max(
    top,
    box('.floor-plan__help-bar')?.bottom ?? top,
    box('.floor-plan__controls-toggle')?.bottom ?? top,
  );
  const panel = box('.floor-plan__control-panel');
  const column = panel && panel.height > panel.width * 2 ? panel : null;
  const inset = {
    top: overlayBottom > top ? Math.ceil(overlayBottom - top) + OVERLAY_GAP : 0,
    right: column ? Math.max(0, Math.ceil(rect.left + fullWidth - column.left) + OVERLAY_GAP) : 0,
  };

  // The desktop viewport grows with the canvas, so the window bounds what is seen.
  const dock = root.ownerDocument.querySelector('.mobile-workspace__nav')?.getBoundingClientRect();
  const windowHeight = root.ownerDocument.defaultView.innerHeight;
  const bottom = dock && dock.height > 0 && dock.top > top ? Math.min(windowHeight, dock.top) : windowHeight;
  return {
    width: fullWidth - inset.right,
    height: bottom - top - inset.top,
    inset,
  };
}
