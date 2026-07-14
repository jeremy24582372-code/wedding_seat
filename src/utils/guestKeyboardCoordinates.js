const DIRECTION_VECTORS = {
  ArrowDown: { axis: 'y', sign: 1 },
  ArrowLeft: { axis: 'x', sign: -1 },
  ArrowRight: { axis: 'x', sign: 1 },
  ArrowUp: { axis: 'y', sign: -1 },
};

function getRectCenter(rect) {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export function resolveGuestKeyboardCoordinates({
  code,
  currentCoordinates,
  collisionRect,
  droppables,
  overId,
}) {
  const direction = DIRECTION_VECTORS[code];
  if (!direction || !collisionRect) return undefined;

  const currentCenter = getRectCenter(collisionRect);
  const crossAxis = direction.axis === 'x' ? 'y' : 'x';
  const candidates = (droppables ?? [])
    .filter(({ id, rect }) => id !== overId && rect)
    .map(({ id, rect }) => {
      const center = getRectCenter(rect);
      const primaryDistance = (center[direction.axis] - currentCenter[direction.axis]) * direction.sign;
      const crossDistance = Math.abs(center[crossAxis] - currentCenter[crossAxis]);
      return {
        id,
        center,
        primaryDistance,
        score: primaryDistance + crossDistance * 2,
      };
    })
    .filter(candidate => candidate.primaryDistance > 0)
    .sort((first, second) => first.score - second.score || first.primaryDistance - second.primaryDistance);

  const target = candidates[0];
  if (!target) return undefined;

  return {
    targetId: target.id,
    coordinates: {
      x: currentCoordinates.x + target.center.x - currentCenter.x,
      y: currentCoordinates.y + target.center.y - currentCenter.y,
    },
  };
}

export function guestKeyboardCoordinates(event, { currentCoordinates, context }) {
  if (!DIRECTION_VECTORS[event.code]) return undefined;
  event.preventDefault();

  const droppables = context.droppableContainers.getEnabled().map(container => ({
    id: container.id,
    rect: context.droppableRects.get(container.id),
  }));
  return resolveGuestKeyboardCoordinates({
    code: event.code,
    currentCoordinates,
    collisionRect: context.collisionRect,
    droppables,
    overId: context.over?.id,
  })?.coordinates;
}
