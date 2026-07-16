export const MOBILE_KEYBOARD_THRESHOLD = 120;

function toFiniteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function getMobileViewportMetrics({
  layoutHeight,
  viewportHeight = layoutHeight,
  viewportOffsetTop = 0,
  viewportOffsetLeft = 0,
  viewportScale = 1,
}) {
  const safeLayoutHeight = Math.max(0, Math.round(toFiniteNumber(layoutHeight)));
  const height = Math.max(0, Math.round(toFiniteNumber(viewportHeight, safeLayoutHeight)));
  const offsetTop = Math.max(0, Math.round(toFiniteNumber(viewportOffsetTop)));
  const offsetLeft = Math.max(0, Math.round(toFiniteNumber(viewportOffsetLeft)));
  const keyboardInset = Math.max(0, safeLayoutHeight - height - offsetTop);
  const scale = Math.max(0.01, toFiniteNumber(viewportScale, 1));

  return {
    height,
    offsetTop,
    offsetLeft,
    keyboardInset,
    keyboardOpen: scale <= 1.05 && keyboardInset >= MOBILE_KEYBOARD_THRESHOLD,
  };
}
