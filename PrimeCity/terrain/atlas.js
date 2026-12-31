// Decimetre-scale gaps are visible under tyres. Both engines consume the
// same signed world coordinates and centimetre samples as the render mesh.
export const size = 512,
  step = 4,
  origin = -1024;
export function unpack(bytes) {
  if (bytes.byteLength !== size * size * 2)
    throw Error("Invalid Terrain3D export");
  return Float32Array.from(new Uint16Array(bytes), (cm) => cm * 0.01);
}
export function bend(x) {
  const t = Math.max(0, Math.min(1, (-x - 375) / 155));
  return 75 * Math.sin(Math.max(0, -x - 375) * 0.012) * t * t * (3 - 2 * t);
}
export function tile(data, i, j) {
  const n = 33,
    positions = new Float32Array(n * n * 3),
    indices = new Uint32Array(32 * 32 * 6);
  let v = 0,
    t = 0;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const a = i * 32 + col,
        b = j * 32 + row;
      positions[v++] = origin + a * step;
      positions[v++] = data[b * size + a];
      positions[v++] = origin + b * step;
      if (row === 32 || col === 32) continue;
      const k = row * n + col;
      indices[t++] = k;
      indices[t++] = k + n;
      indices[t++] = k + n + 1;
      indices[t++] = k;
      indices[t++] = k + n + 1;
      indices[t++] = k + 1;
    }
  }
  return { positions, indices };
}
