// Emberfall Vale — seeded random numbers.
// One clear job: a small deterministic RNG (mulberry32) plus the helpers the
// world generator and the screenshot scenes use, so the same seed always
// builds the same vale.
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer in [min, max] inclusive.
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Float in [min, max).
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

// Pick one element of an array.
export function randPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// Deterministic 2D value noise in [0, 1): cheap hash of integer grid points,
// smoothed — used for grass patches and ground texture.
export function hashNoise(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
