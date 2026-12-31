import { cuts } from "./cuts.js";
import { highwayZ, metros } from "./hubs.js";

// Both rendering and collision consume the same clipped spans.
export function spans(lo, hi, openings) {
  const result = [];
  for (const [a, b] of openings) {
    if (a >= hi) break;
    if (b <= lo) continue;
    if (a > lo) result.push([lo, a]);
    lo = Math.max(lo, b);
  }
  if (lo < hi) result.push([lo, hi]);
  return result;
}
const interchange = (half) => metros.map((c) => [c.x - half, c.x + half]);
export const inland = [...cuts.coast, ...interchange(92)].sort(
  (a, b) => a[0] - b[0],
);
export const offshore = interchange(98);
export function nearEntrance(x, r) {
  return inland.some(([a, b]) => x + r >= a && x - r <= b);
}
export function localGaps(x, z, along, side) {
  if (along && z === 0 && x < 3900)
    return side < 0 ? [...cuts.north, [3263, 3397]] : cuts.south;
  if (!along && x === 3330) return [[-67, 0]];
  if (!along && z === -1054) return [[-1568, -1485]];
  return [];
}

// Conservative clearance around each small curved beam, including its ends.
export function crossesStreet(a, b) {
  const x = (a[0] + b[0]) / 2,
    z = (a[2] + b[2]) / 2;
  const reach = Math.hypot(a[0] - b[0], a[2] - b[2]) / 2;
  return cuts.bends.some(([width, u, v, U, V]) => {
    const dx = U - u,
      dz = V - v;
    const t = Math.min(
      1,
      Math.max(0, ((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz || 1)),
    );
    return Math.hypot(x - u - t * dx, z - v - t * dz) <= width / 2 + reach + 3;
  });
}

// Test whole footprints, including buildings whose centre lies off the road.
export function blocksHighway(points) {
  let l = Infinity,
    r = -Infinity,
    n = Infinity,
    s = -Infinity;
  for (const [x, z] of points) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    n = Math.min(n, z);
    s = Math.max(s, z);
  }
  if (r >= 2468 && l <= 4168 && s >= -16 && n <= 16) return true;
  if (r >= 4480 && l <= 105000 && s >= highwayZ - 19 && n <= highwayZ + 18)
    return true;
  for (const c of metros) {
    if (n > highwayZ || s < c.z + 798) continue;
    if (r >= c.x - 11 && l <= c.x + 11) return true;
    if (s >= highwayZ - 102 && r >= c.x - 95 && l <= c.x + 95) return true;
  }
  return false;
}
