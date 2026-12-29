// A schematic of the public visit order. Distances and times are private.
// Bound the drawing cost even on a post with hundreds of stops.
export function routeMark(count: number) {
  const total = Math.min(6, Math.max(0, Math.floor(count)));
  return Array.from({ length: total }, (_, i) => ({
    x: total === 1 ? 50 : 5 + (90 * i) / (total - 1),
    end: i === 0 || i === total - 1,
  }));
}
export function endpoints(stops: string[]) {
  return stops.length < 2
    ? stops.join('')
    : stops[0] + ' → ' + stops[stops.length - 1];
}
