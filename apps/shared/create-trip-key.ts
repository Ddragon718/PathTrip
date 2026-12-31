import type { CreateTripInput } from '@pathtrip/api-client';

// A key describes one submission in this sheet, even if its response was lost.
// It grants no access. The server scopes it to the signed-in user.
export function createTripKey() {
  const keys = new Map<string, string>();
  return (input: CreateTripInput) => {
    const signature = JSON.stringify([
      input.title.trim(),
      input.region.trim(),
      input.startDate,
      input.endDate,
      input.destinationType,
      input.mapPreference,
    ]);
    const previous = keys.get(signature);
    if (previous) return previous;
    const random = () => Math.random().toString(36).slice(2).padEnd(10, '0');
    const key = [Date.now().toString(36), random(), random()].join('-');
    keys.set(signature, key);
    return key;
  };
}
