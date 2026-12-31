import * as T from "three";

// Periodic value noise. Bake five octaves once; the shader takes one
// filtered sample instead of reevaluating each octave for every pixel.
export function wearTexture(size = 256) {
  const values = new Float32Array(size * size);
  let seed = 103;
  for (let n = 4, weight = 0.46; n <= 64; n *= 2, weight *= 0.58) {
    const grid = Float32Array.from({ length: n * n }, () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    });
    const smooth = (t) => t * t * (3 - 2 * t);
    for (let j = 0; j < size; j++) {
      const z = (j * n) / size,
        iz = Math.floor(z),
        v = smooth(z - iz);
      const row = iz * n,
        next = ((iz + 1) % n) * n;
      for (let i = 0; i < size; i++) {
        const x = (i * n) / size,
          ix = Math.floor(x),
          u = smooth(x - ix),
          k = (ix + 1) % n;
        const a = grid[row + ix] * (1 - u) + grid[row + k] * u;
        const b = grid[next + ix] * (1 - u) + grid[next + k] * u;
        values[j * size + i] += weight * (a * (1 - v) + b * v);
      }
    }
  }
  const bytes = Uint8Array.from(values, (x) =>
    Math.round(Math.max(0, Math.min(1, 0.5 + x * 1.36)) * 255),
  );
  const map = new T.DataTexture(bytes, size, size, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
export const wear = wearTexture();
