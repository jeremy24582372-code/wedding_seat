export function clampInspectorNumber(rawValue, { min, max } = {}) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) return null;
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) return null;

  let nextValue = Math.round(parsed);
  if (Number.isFinite(min)) nextValue = Math.max(min, nextValue);
  if (Number.isFinite(max)) nextValue = Math.min(max, nextValue);
  return nextValue;
}
