const DEFAULT_GAP = 12;
const DEFAULT_MARGIN = 12;
const DEFAULT_ARROW_PADDING = 24;

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeRect(rect = {}) {
  const left = finiteNumber(rect.left);
  const top = finiteNumber(rect.top);
  const width = Math.max(0, finiteNumber(rect.width, finiteNumber(rect.right) - left));
  const height = Math.max(0, finiteNumber(rect.height, finiteNumber(rect.bottom) - top));

  return {
    left,
    top,
    right: finiteNumber(rect.right, left + width),
    bottom: finiteNumber(rect.bottom, top + height),
    width,
    height,
  };
}

export function resolveAnchoredPopoverLayout({
  anchorRect,
  popoverSize,
  viewportRect,
  gap = DEFAULT_GAP,
  margin = DEFAULT_MARGIN,
  arrowPadding = DEFAULT_ARROW_PADDING,
}) {
  const anchor = normalizeRect(anchorRect);
  const viewport = normalizeRect(viewportRect);
  const width = Math.max(0, finiteNumber(popoverSize?.width));
  const height = Math.max(0, finiteNumber(popoverSize?.height));
  const safeGap = Math.max(0, finiteNumber(gap, DEFAULT_GAP));
  const safeMargin = Math.max(0, finiteNumber(margin, DEFAULT_MARGIN));
  const minLeft = viewport.left + safeMargin;
  const maxLeft = Math.max(minLeft, viewport.right - safeMargin - width);
  const minTop = viewport.top + safeMargin;
  const maxTop = Math.max(minTop, viewport.bottom - safeMargin - height);
  const anchorCenterX = anchor.left + anchor.width / 2;
  const preferredLeft = anchorCenterX - width / 2;
  const aboveTop = anchor.top - safeGap - height;
  const belowTop = anchor.bottom + safeGap;
  const fitsAbove = aboveTop >= minTop;
  const fitsBelow = belowTop <= maxTop;
  const spaceAbove = Math.max(0, anchor.top - minTop);
  const spaceBelow = Math.max(0, viewport.bottom - safeMargin - anchor.bottom);

  let placement;
  if (fitsAbove) {
    placement = 'above';
  } else if (fitsBelow) {
    placement = 'below';
  } else {
    placement = spaceAbove >= spaceBelow ? 'above' : 'below';
  }

  const left = clamp(preferredLeft, minLeft, maxLeft);
  const preferredTop = placement === 'above' ? aboveTop : belowTop;
  const top = clamp(preferredTop, minTop, maxTop);
  const maxArrowOffset = Math.max(width / 2, width - Math.max(0, arrowPadding));
  const minArrowOffset = Math.min(width / 2, Math.max(0, arrowPadding));
  const arrowOffset = clamp(anchorCenterX - left, minArrowOffset, maxArrowOffset);

  return {
    left: Math.round(left),
    top: Math.round(top),
    placement,
    arrowOffset: Math.round(arrowOffset),
  };
}

