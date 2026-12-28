import type { SwipeBackProps } from '../lib/back-gesture';

// Web and Android retain their normal navigation controls.
export function SwipeBack({ children }: SwipeBackProps) {
  return <>{children}</>;
}
