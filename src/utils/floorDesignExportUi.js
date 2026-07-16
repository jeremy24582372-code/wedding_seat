const LAYOUT_MODE_ALIGNED_GRID = 'aligned-grid';
const POSITION_EPSILON_MM = 0.001;

const EXPORT_ACTION_LABEL = {
  pdf: '開啟列印畫面',
  png: '下載 PNG',
  svg: '下載 SVG',
};

export function resolveFloorExportActionState({
  mode = 'pdf',
  hasPreview = false,
  isStale = false,
  isExporting = false,
  hasWarnings = false,
  hasError = false,
} = {}) {
  const actionLabel = EXPORT_ACTION_LABEL[mode] ?? EXPORT_ACTION_LABEL.pdf;

  if (isExporting) {
    return {
      disabled: true,
      label: mode === 'png' ? '正在產生 PNG…' : '處理中…',
    };
  }
  if (!hasPreview) return { disabled: true, label: '請先產生預覽' };
  if (isStale) return { disabled: true, label: '請重新產生預覽' };

  return {
    disabled: false,
    label: hasError
      ? `重試${actionLabel}`
      : `${hasWarnings ? '仍要' : ''}${actionLabel}`,
  };
}

export function listFloorDesignAdjustmentTargets(layoutModel) {
  const labels = (layoutModel?.tables ?? [])
    .flatMap(table => table.seatLabels ?? [])
    .map(label => ({
      type: 'label',
      id: label.guestId,
      label: label.guestName || '未命名賓客',
    }));
  const tables = layoutModel?.layoutMode === LAYOUT_MODE_ALIGNED_GRID
    ? (layoutModel?.tables ?? []).map(table => ({
      type: 'table',
      id: table.id,
      label: table.label || '未命名桌次',
    }))
    : [];
  const venues = (layoutModel?.venueElements ?? []).map(element => ({
    type: 'venue',
    id: element.id,
    label: element.label || '未命名場地物件',
  }));

  return { labels, tables, venues };
}

export function findFloorDesignAdjustmentTarget(layoutModel, type, id) {
  if (!id) return null;

  if (type === 'label') {
    const label = (layoutModel?.tables ?? [])
      .flatMap(table => table.seatLabels ?? [])
      .find(item => item.guestId === id);
    return label ? {
      type,
      id,
      label: label.guestName || '未命名賓客',
      box: label.labelBox,
    } : null;
  }

  if (type === 'venue') {
    const venue = (layoutModel?.venueElements ?? []).find(item => item.id === id);
    return venue?.printBox ? {
      type,
      id,
      label: venue.label || '未命名場地物件',
      box: venue.printBox,
    } : null;
  }

  if (type === 'table' && layoutModel?.layoutMode === LAYOUT_MODE_ALIGNED_GRID) {
    const table = (layoutModel?.tables ?? []).find(item => item.id === id);
    const position = table?.printPosition;
    if (!position) return null;
    const radius = Number.isFinite(position.seatOrbitRadius)
      ? position.seatOrbitRadius
      : position.radius;

    return {
      type,
      id,
      label: table.label || '未命名桌次',
      box: {
        x: position.centerX - radius,
        y: position.centerY - radius,
        width: radius * 2,
        height: radius * 2,
      },
    };
  }

  return null;
}

export function nudgeFloorDesignAdjustment(layoutModel, selection, delta = {}) {
  const target = findFloorDesignAdjustmentTarget(
    layoutModel,
    selection?.type,
    selection?.id
  );
  if (!target) return null;

  const deltaX = Number.isFinite(delta.x) ? delta.x : 0;
  const deltaY = Number.isFinite(delta.y) ? delta.y : 0;
  const effectiveOffsetY = Number(layoutModel?.effectiveContentOffsetY ?? 0);

  if (target.type === 'table') {
    const storedPoint = clampTableOverrideTopLeft(
      {
        x: target.box.x + deltaX,
        y: target.box.y + deltaY - effectiveOffsetY,
      },
      target.box,
      layoutModel?.contentFrame,
      effectiveOffsetY
    );
    return {
      target,
      overridePoint: storedPoint,
      visiblePoint: {
        x: storedPoint.x,
        y: roundPoint(storedPoint.y + effectiveOffsetY),
      },
    };
  }

  const baseFrame = layoutModel?.manualAdjustmentFrame ?? layoutModel?.contentFrame;
  const visibleFrame = baseFrame ? {
    ...baseFrame,
    y: roundPoint(baseFrame.y + effectiveOffsetY),
  } : null;
  const overridePoint = clampBoxTopLeft(
    {
      x: target.box.x + deltaX,
      y: target.box.y + deltaY,
    },
    target.box,
    visibleFrame
  );

  return {
    target,
    overridePoint,
    visiblePoint: overridePoint,
  };
}

export function canNudgeFloorDesignAdjustment(layoutModel, selection, delta, options = {}) {
  const result = nudgeFloorDesignAdjustment(layoutModel, selection, delta);
  if (!result) return false;
  if (isFloorDesignTableNudgeOffsetLimited(layoutModel, selection, delta, options)) {
    return false;
  }

  return result.visiblePoint.x !== roundPoint(result.target.box.x)
    || result.visiblePoint.y !== roundPoint(result.target.box.y);
}

export function isFloorDesignTableNudgeOffsetLimited(
  layoutModel,
  selection,
  delta = {},
  { requestedContentOffsetY } = {}
) {
  if (selection?.type !== 'table' || Number(delta.y ?? 0) >= 0) return false;

  const effectiveOffsetY = Number(layoutModel?.effectiveContentOffsetY ?? 0);
  const requestedOffsetY = Number(requestedContentOffsetY);
  if (!Number.isFinite(requestedOffsetY)
    || requestedOffsetY <= effectiveOffsetY + POSITION_EPSILON_MM) {
    return false;
  }

  const target = findFloorDesignAdjustmentTarget(layoutModel, selection.type, selection.id);
  if (!target) return false;

  const targetCenterY = target.box.y + target.box.height / 2;
  const otherTableCenters = (layoutModel?.tables ?? [])
    .filter(table => table.id !== selection.id)
    .map(table => table.printPosition?.centerY)
    .filter(Number.isFinite);
  const otherMaximumCenterY = otherTableCenters.length > 0
    ? Math.max(...otherTableCenters)
    : Number.NEGATIVE_INFINITY;

  return otherMaximumCenterY < targetCenterY - POSITION_EPSILON_MM;
}

function clampTableOverrideTopLeft(point, sourceBox, frame, effectiveOffsetY) {
  const safeFrame = frame ?? { x: 0, y: 0, width: 210, height: 297 };
  const width = Number.isFinite(sourceBox?.width) ? sourceBox.width : 0;
  const height = Number.isFinite(sourceBox?.height) ? sourceBox.height : 0;
  const radiusY = height / 2;

  return {
    x: roundPoint(clamp(point.x, safeFrame.x, safeFrame.x + safeFrame.width - width)),
    y: roundPoint(clamp(
      point.y,
      safeFrame.y,
      safeFrame.y + safeFrame.height - effectiveOffsetY - radiusY
    )),
  };
}

function clampBoxTopLeft(point, sourceBox, frame) {
  const safeFrame = frame ?? { x: 0, y: 0, width: 210, height: 297 };
  const width = Number.isFinite(sourceBox?.width) ? sourceBox.width : 0;
  const height = Number.isFinite(sourceBox?.height) ? sourceBox.height : 0;

  return {
    x: roundPoint(clamp(point.x, safeFrame.x, safeFrame.x + safeFrame.width - width)),
    y: roundPoint(clamp(point.y, safeFrame.y, safeFrame.y + safeFrame.height - height)),
  };
}

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function roundPoint(value) {
  return Math.round(Number(value ?? 0) * 1000) / 1000;
}
