// Distances are in points, velocities in points per second.
export const settle = {
  mass: 1,
  energyThreshold: 0.0001,
  stiffness: 355,
  damping: 36,
  overshootClamping: true,
};

export const swipeWidth = 84;

export function revealDelete(distance: number, velocityX: number): boolean {
  'worklet';
  const projected = distance - Math.max(-600, Math.min(600, velocityX)) * 0.05;
  return projected >= swipeWidth / 2;
}

export function clampPanel(y: number, travel: number): number {
  'worklet';
  return Math.max(0, Math.min(y, travel));
}

export function expandPanel(
  y: number,
  velocity: number,
  travel: number
): boolean {
  'worklet';
  if (travel <= 0) return true;
  return (
    clampPanel(y, travel) + Math.max(-900, Math.min(900, velocity)) * 0.2 <
    travel / 2
  );
}

export function panelTravel(
  height: number,
  top: number,
  bottom: number,
  fontScale: number
): number {
  // Leave enough room for both the map and an accessible list. At short
  // heights or large type the list scrolls from the start.
  const travel =
    height - top - 68 - bottom - 335 - Math.max(0, fontScale - 1) * 160;
  return travel < 120 ? 0 : travel;
}
