import { apronEast } from "./airfield.js";
import { links, hubs } from "./hubs.js";

// Candidate and road coordinates are in metres in the same local frame.
// The final obstacles are emitted in world space for both physics engines.
export function kerbs(roads, buildings, offsetX = 0, offsetZ = 0) {
  const bins = new Map(),
    vertices = [];
  const key = (x, z) => x * 65536 + z;
  function index(x, z, u, v, item) {
    for (let i = Math.floor(x / 24); i <= Math.floor(u / 24); i++)
      for (let j = Math.floor(z / 24); j <= Math.floor(v / 24); j++) {
        const k = key(i, j);
        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(item);
      }
  }
  for (const [, width, line] of roads)
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [u, v] = line[i],
        dx = u - x,
        dz = v - z;
      const l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      const radius = width / 2 + 0.74,
        pad = radius + 2;
      index(
        Math.min(x, u) - pad,
        Math.min(z, v) - pad,
        Math.max(x, u) + pad,
        Math.max(z, v) + pad,
        (a, b) => {
          const t = ((a - x) * dx + (b - z) * dz) / l;
          // Include the end cap, zebra crossings and turning clearance.
          return (
            t >= -2 &&
            t <= l + 2 &&
            Math.abs((a - x) * dz - (b - z) * dx) <= radius * l
          );
        },
      );
    }
  for (const [, ring] of buildings) {
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    index(
      Math.min(...xs),
      Math.min(...zs),
      Math.max(...xs),
      Math.max(...zs),
      (x, z) => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [a, b] = ring[i],
            [c, d] = ring[j];
          if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a)
            inside = !inside;
        }
        return inside;
      },
    );
  }
  function reserve(x, z, lamp = false) {
    const a = x - offsetX,
      b = z - offsetZ;
    if (
      links.some(
        ([u, v, w, d]) =>
          Math.abs(x - u) < w / 2 + 2 && Math.abs(z - v) < d / 2 + 2,
      )
    )
      return false;
    // The port turning arcs extend beyond the rectangles used by the map.
    if (Math.abs(x - 3330) < 69 && Math.abs(z + 35) < 35) return false;
    if (
      hubs.some(
        ([, u, v]) =>
          x > u - 405 && x < u + apronEast + 5 && Math.abs(z - v) < 540,
      )
    )
      return false;
    if (x >= 124 && x < 811 && Math.abs(z + 216) < 13) return false;
    if (
      bins
        .get(key(Math.floor(a / 24), Math.floor(b / 24)))
        ?.some((test) => test(a, b))
    )
      return false;
    index(
      a - 3,
      b - 3,
      a + 3,
      b + 3,
      (u, v) => (u - a) ** 2 + (v - b) ** 2 < 9,
    );
    // One static triangle soup per district, with outward-wound faces.
    const r = lamp ? 0.12 : 0.205,
      h = lamp ? 6 : 3.45;
    const corners = [
      [x - r, z - r],
      [x + r, z - r],
      [x + r, z + r],
      [x - r, z + r],
    ];
    for (let k = 0; k < 4; k++) {
      const [p, q] = corners[k],
        [u, v] = corners[(k + 1) % 4];
      vertices.push(p, 0, q, p, h, q, u, h, v, p, 0, q, u, h, v, u, 0, v);
    }
    vertices.push(
      x - r,
      h,
      z - r,
      x - r,
      h,
      z + r,
      x + r,
      h,
      z + r,
      x - r,
      h,
      z - r,
      x + r,
      h,
      z + r,
      x + r,
      h,
      z - r,
    );
    return true;
  }
  return { reserve, vertices };
}
