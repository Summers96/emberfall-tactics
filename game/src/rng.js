// Deterministic seeded RNG (mulberry32). A run is fully reproducible from
// its ?seed= parameter, which also keeps screenshot scenes stable.

export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    // Integer in [lo, hi], inclusive.
    int(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    // True with p percent probability.
    chance(p) { return next() * 100 < p; },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    // Small deterministic jitter around zero, for damage variance.
    jitter(n) { return Math.floor(next() * (2 * n + 1)) - n; },
  };
}

// Stable per-tile hash used by the renderer for texture variation. It is
// deliberately independent of the gameplay RNG so painting a frame never
// perturbs combat outcomes.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
