/** A seeded random-number generator (mulberry32), so every run is the same. */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const people = (n) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, icon: 'cat' }));
export const COUNTS = [2, 3, 4, 5, 6];
export const near = (value, target, tolerance) => Math.abs(value - target) <= tolerance;
/** Every saved state has to survive a trip through JSON. */
export const viaJson = (x) => JSON.parse(JSON.stringify(x));
