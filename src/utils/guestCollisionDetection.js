import { closestCenter, pointerWithin } from '@dnd-kit/core';

export function createGuestCollisionDetection({
  pointerStrategy = pointerWithin,
  rectStrategy = closestCenter,
} = {}) {
  return (args) => {
    const pointerCollisions = pointerStrategy(args);
    if (pointerCollisions.length > 0) return pointerCollisions;
    return args.pointerCoordinates == null ? rectStrategy(args) : pointerCollisions;
  };
}

export const guestCollisionDetection = createGuestCollisionDetection();
