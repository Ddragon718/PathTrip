export const photoSize = 384;

export function squareCrop(width: number, height: number) {
  const size = Math.min(width, height);
  if (!Number.isFinite(size) || size <= 0)
    throw new Error('Invalid photo size');
  return {
    originX: Math.floor((width - size) / 2),
    originY: Math.floor((height - size) / 2),
    width: size,
    height: size,
  };
}
