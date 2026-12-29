import type { ReactNode } from 'react';

export interface SwipeBackProps {
  children: ReactNode;
  onBack: () => void;
  enabled?: boolean;
  inline?: boolean;
}

export const backEdge = 26;
export const verticalTolerance = 12;

// Distance is in points, velocity in points per second. Reversing direction
// before release cancels a drag, even if it once crossed the threshold.
export function shouldGoBack(
  width: number,
  dx: number,
  dy: number,
  velocity: number
) {
  'worklet';
  if (width <= 0 || dx < 28 || Math.abs(dy) >= dx || velocity < -180)
    return false;
  return dx >= width * 0.33 || velocity >= 650;
}
