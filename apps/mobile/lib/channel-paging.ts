// The left edge belongs to back navigation. A predominantly horizontal
// release elsewhere can only move a single page, even on a fast flick.
export function channelPage(
  current: number,
  count: number,
  width: number,
  dx: number,
  dy: number,
  velocity: number
): number {
  'worklet';
  if (
    current < 0 ||
    current >= count ||
    width <= 0 ||
    Math.abs(dx) < 24 ||
    Math.abs(dx) <= Math.abs(dy) ||
    velocity * Math.sign(dx) < -150
  )
    return current;
  if (Math.abs(dx) < width * 0.21 && Math.abs(velocity) < 520) return current;
  return Math.min(count - 1, Math.max(0, current - Math.sign(dx)));
}
