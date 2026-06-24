export const CANVAS_LAYER_TABLE = 'table';
export const CANVAS_LAYER_VENUE = 'venue';

export function makeCanvasLayerRef(kind, id) {
  const normalizedKind = kind === CANVAS_LAYER_TABLE ? CANVAS_LAYER_TABLE : CANVAS_LAYER_VENUE;
  return {
    kind: normalizedKind,
    id: String(id ?? '').trim(),
  };
}

export function canvasLayerKey(ref) {
  return `${ref?.kind ?? ''}:${ref?.id ?? ''}`;
}

export function buildDefaultCanvasLayerOrder(tables = [], venueElements = []) {
  return [
    ...(venueElements ?? []).map(element => makeCanvasLayerRef(CANVAS_LAYER_VENUE, element?.id)),
    ...(tables ?? []).map(table => makeCanvasLayerRef(CANVAS_LAYER_TABLE, table?.id)),
  ].filter(ref => ref.id);
}

export function normalizeCanvasLayerOrder(value, tables = [], venueElements = []) {
  const validRefs = new Set(buildDefaultCanvasLayerOrder(tables, venueElements).map(canvasLayerKey));
  const seen = new Set();
  const normalized = [];

  listLayerValues(value).forEach(item => {
    const ref = normalizeLayerRef(item);
    const key = canvasLayerKey(ref);
    if (!ref.id || !validRefs.has(key) || seen.has(key)) return;
    seen.add(key);
    normalized.push(ref);
  });

  buildDefaultCanvasLayerOrder(tables, venueElements).forEach(ref => {
    const key = canvasLayerKey(ref);
    if (seen.has(key)) return;
    seen.add(key);
    normalized.push(ref);
  });

  return normalized;
}

export function addCanvasLayerRef(order, ref, options = {}) {
  const baseOrder = removeCanvasLayerRef(order, ref);
  const nextRef = makeCanvasLayerRef(ref?.kind, ref?.id);
  if (!nextRef.id) return baseOrder;

  if (options.mode === 'above-source' && options.sourceRef) {
    const sourceIndex = baseOrder.findIndex(item => canvasLayerKey(item) === canvasLayerKey(options.sourceRef));
    if (sourceIndex >= 0) {
      return [
        ...baseOrder.slice(0, sourceIndex + 1),
        nextRef,
        ...baseOrder.slice(sourceIndex + 1),
      ];
    }
  }

  if (options.mode === 'below-tables') {
    const firstTableIndex = baseOrder.findIndex(item => item.kind === CANVAS_LAYER_TABLE);
    if (firstTableIndex >= 0) {
      return [
        ...baseOrder.slice(0, firstTableIndex),
        nextRef,
        ...baseOrder.slice(firstTableIndex),
      ];
    }
  }

  return [...baseOrder, nextRef];
}

export function removeCanvasLayerRef(order, ref) {
  const removeKey = canvasLayerKey(ref);
  return (order ?? []).filter(item => canvasLayerKey(item) !== removeKey);
}

export function moveCanvasLayerRef(order, ref, action) {
  const normalizedOrder = [...(order ?? [])];
  const currentIndex = normalizedOrder.findIndex(item => canvasLayerKey(item) === canvasLayerKey(ref));
  if (currentIndex < 0) return normalizedOrder;

  if (action === 'top') {
    return moveItem(normalizedOrder, currentIndex, normalizedOrder.length - 1);
  }
  if (action === 'bottom') {
    return moveItem(normalizedOrder, currentIndex, 0);
  }
  if (action === 'up') {
    return moveItem(normalizedOrder, currentIndex, Math.min(normalizedOrder.length - 1, currentIndex + 1));
  }
  if (action === 'down') {
    return moveItem(normalizedOrder, currentIndex, Math.max(0, currentIndex - 1));
  }

  return normalizedOrder;
}

/**
 * Move a layer ref directly to a target index.
 * Used by the drag-and-drop layer reordering UI.
 */
export function moveCanvasLayerToIndex(order, ref, targetIndex) {
  const normalizedOrder = [...(order ?? [])];
  const currentIndex = normalizedOrder.findIndex(item => canvasLayerKey(item) === canvasLayerKey(ref));
  if (currentIndex < 0) return normalizedOrder;
  const clampedTarget = Math.max(0, Math.min(normalizedOrder.length - 1, targetIndex));
  return moveItem(normalizedOrder, currentIndex, clampedTarget);
}

function listLayerValues(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([, item]) => item);
}

function normalizeLayerRef(item) {
  if (typeof item === 'string') {
    const [kind, ...idParts] = item.split(':');
    return makeCanvasLayerRef(kind, idParts.join(':'));
  }

  if (!item || typeof item !== 'object') return makeCanvasLayerRef(CANVAS_LAYER_VENUE, '');
  return makeCanvasLayerRef(item.kind, item.id);
}

function moveItem(items, fromIndex, toIndex) {
  if (fromIndex === toIndex) return items;
  const next = [...items];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}
