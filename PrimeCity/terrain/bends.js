import { crossesStreet } from "./intersections.js";
import { highwayZ, links, metros } from "./hubs.js";

// Metres in the same coordinate system as the atlas. The two tangent arcs
// replace the ends of the old axis-aligned slabs, not a visual overlay.
export const straightLinks = links.map(([x, z, w, d]) => {
  if (x === 592) return [592, -642.5, 25, 475]; // to the foot of the graded bridge
  if (x === 3330) return [x, -196.5, w, 367];
  if (x === 4120) return [4034, 0, 268, 32];
  if (x === 4324) return [x, -792, 32, 1272];
  if (w > 10000) return [(4480 + 105000) / 2, highwayZ, 105000 - 4480, 32];
  return [x, z, w, d];
});
const quarter = Math.PI / 2;
function arc(cx, cz, sign, radius = 156) {
  return Array.from({ length: 33 }, (_, i) => {
    const t = (quarter * i) / 32;
    return sign === 1
      ? [cx + radius * Math.sin(t), cz + radius * Math.cos(t)]
      : [cx - radius * Math.cos(t), cz - radius * Math.sin(t)];
  });
}
const turns = [
  [4168, -156, 1],
  [4480, -1428, -1],
];
export const bends = turns.map((args) => arc(...args));

// Each quadrant is the enlarged driveable corner of the same junction.
// sx and sz point from the intersection into the selected quadrant.
const quadrants = [];
function flare(x, z, hw, hd, sx, sz, rise, radius) {
  const centerX = x + sx * (hw + radius),
    centerZ = z + sz * (hd + radius);
  const line = (r, n) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = (i / n) * quarter;
      return [centerX - sx * r * Math.sin(t), centerZ - sz * r * Math.cos(t)];
    });
  quadrants.push({ x, z, hw, hd, sx, sz, rise, radius, line });
}
for (const sx of [-1, 1]) {
  for (const city of metros)
    for (const sz of [-1, 1])
      flare(city.x, highwayZ, sz > 0 ? 15 : 9, 16, sx, sz, 0, 83);
  flare(3330, 0, 13, 13, sx, -1, 0, 54);
  flare(592, -216, 12.5, 11, sx, -1, 10, sx < 0 ? 31.5 : 33.5);
}
export const ramps = quadrants.map(({ line, radius }) =>
  line(radius + 4.5, 12),
);

// Emit the same vertices for rendering, pedestrian queries and Jolt.
export function junctionGeometry() {
  const patches = [];
  function patch() {
    const triangles = [],
      rails = [],
      marks = [];
    patches.push({ triangles, rails, marks });
    const tri = (a, b, c) => {
      const cross =
        (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      if (Math.abs(cross) < 1e-7) return;
      if (cross > 0) triangles.push(...a, ...b, ...c);
      else triangles.push(...a, ...c, ...b);
    };
    const strip = (a, b, c, d) => {
      tri(a, b, c);
      tri(a, c, d);
    };
    return {
      tri,
      strip,
      rail: (a, b) => rails.push([a, b]),
      mark: (a, b, tint, width = 0.15) => marks.push([a, b, tint, width]),
    };
  }
  const pt = ([x, z], y = 0) => [x, y, z];
  for (const turn of turns) {
    const deck = patch();
    const ring = (offset) => arc(...turn, 156 + offset).map((p) => pt(p));
    const inside = ring(-16),
      outside = ring(16);
    for (let i = 0; i < 32; i++)
      deck.strip(inside[i], inside[i + 1], outside[i + 1], outside[i]);
    for (const side of [-1, 1]) {
      const wall = ring(side * 15.66),
        edge = ring(side * 15.13),
        median = ring(side * 0.18),
        lane1 = ring(side * 5.33),
        lane2 = ring(side * 10.67);
      for (let i = 0; i < 32; i++) {
        deck.rail(wall[i], wall[i + 1]);
        deck.mark(edge[i], edge[i + 1], 0xf6f6ed, 0.2);
        deck.mark(median[i], median[i + 1], 0xffbd49);
        if (i % 2 === 0)
          for (const lane of [lane1, lane2])
            deck.mark(lane[i], lane[i + 1], 0xf2f5f1);
      }
    }
  }
  for (const { x, z, hw, hd, sx, sz, rise, radius, line } of quadrants) {
    const deck = patch(),
      n = radius > 60 ? 14 : 9;
    const corner = [x + sx * hw, rise, z + sz * hd];
    const points = line(radius, n).map((v) => pt(v, rise));
    const wall = line(radius + 0.34, n).map((v) => pt(v, rise));
    const edge = line(radius + 0.9, n).map((v) => pt(v, rise));
    for (let i = 0; i < n; i++) {
      deck.tri(corner, points[i], points[i + 1]);
      if (z === highwayZ && sz < 0 && crossesStreet(wall[i], wall[i + 1]))
        continue;
      deck.rail(wall[i], wall[i + 1]);
      deck.mark(edge[i], edge[i + 1], 0xfff4d1, 0.23);
    }
  }
  // Prime airport rises ten metres to meet the existing navigable bridge.
  const approach = patch();
  const section = (index, dx) => {
    const z = -405 + (178 * index) / 32,
      t = Math.min(1, (z + 405) / 142);
    return [592 + dx, 10 * t * t * (3 - 2 * t), z];
  };
  for (let i = 0; i < 32; i++) {
    approach.strip(
      section(i, -12.5),
      section(i, 12.5),
      section(i + 1, 12.5),
      section(i + 1, -12.5),
    );
    approach.mark(section(i, 0), section(i + 1, 0), 0xffc15a, 0.25);
    for (const side of [-1, 1]) {
      const a = section(i, side * 12.16),
        b = section(i + 1, side * 12.16);
      const end = side < 0 ? -258.5 : -260.5;
      if (a[2] < end) {
        b[2] = Math.min(b[2], end);
        approach.rail(a, b);
      }
    }
  }
  return patches;
}

// v² = u² + 2as. Keep reserve for steering at the two blind approaches.
// Return a brake fraction, never a velocity reset or automated steering.
export function curveAssist({ x, z }, velocity, speed) {
  if (speed < 30 || x < 3240 || x > 5408) return 0;
  let distance = Infinity;
  if (Math.abs(z) < 16 && x < 4168 && velocity.x > 0) distance = 4168 - x;
  else if (Math.abs(z - highwayZ) < 16 && x > 4480 && velocity.x < 0)
    distance = x - 4480;
  else if (Math.abs(x - 4324) < 16 && z >= -1428 && z <= -156)
    distance = velocity.z > 0 ? -156 - z : z + 1428;
  else if (
    (x >= 4168 &&
      z >= -156 &&
      Math.abs(Math.hypot(x - 4168, z + 156) - 156) < 16) ||
    (x <= 4480 &&
      z <= -1428 &&
      Math.abs(Math.hypot(x - 4480, z + 1428) - 156) < 16)
  )
    distance = 0;
  const safe = Math.sqrt(30 ** 2 + 10.5 * Math.max(0, distance - 14));
  return Math.min(0.8, Math.max(0, (speed - safe) * 0.22));
}
