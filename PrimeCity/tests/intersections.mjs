import assert from "node:assert/strict";
import R from "@dimforge/rapier3d-compat";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { streetRoute, useRoads } from "../terrain/guidance.js";
import { junctionGeometry } from "../terrain/bends.js";
import {
  inland,
  offshore,
  spans,
  blocksHighway,
  localGaps,
} from "../terrain/intersections.js";
import { metros, highwayZ } from "../terrain/hubs.js";

await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 });
function rail(x, z, X, Z) {
  const yaw = Math.atan2(z - Z, X - x);
  world.createCollider(
    R.ColliderDesc.cuboid((Math.hypot(X - x, Z - z) + 0.06) / 2, 0.6, 0.27)
      .setTranslation((x + X) / 2, 0.6, (z + Z) / 2)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
  );
}
for (const side of [-1, 1]) {
  const z = highwayZ + side * 15.66;
  for (let lo = 4480; lo < 105000; lo += 2000)
    for (const [l, r] of spans(
      lo,
      Math.min(lo + 2000, 105000),
      side < 0 ? inland : offshore,
    ))
      rail(l, z, r, z);
}
for (const patch of junctionGeometry())
  for (const [a, b] of patch.rails) rail(a[0], a[2], b[0], b[2]);
world.step();

const graph = new Int32Array(
  gunzipSync(readFileSync("terrain/navigation.gz")).buffer,
);
useRoads(graph);
function check(x, z, X, Z) {
  const len = Math.hypot(X - x, Z - z);
  for (let i = 0; i <= Math.ceil(len); i++) {
    const t = i / Math.ceil(len),
      p = { x: x + (X - x) * t, y: 0.6, z: z + (Z - z) * t };
    assert(
      !world.intersectionWithShape(
        p,
        { x: 0, y: 0, z: 0, w: 1 },
        new R.Ball(1.25),
      ),
      JSON.stringify({ x, z, X, Z, p }),
    );
  }
}
for (const target of [
  { x: 20, z: 50 },
  { x: 83000, z: 0 },
  { x: 59000, z: 0 },
]) {
  const route = streetRoute({ x: 64500, z: -8999 }, target, true);
  const i = route.findIndex((p) => p.z >= -1600);
  assert(i > 0);
  for (let k = i - 1; k <= i + 15; k++)
    check(route[k].x, route[k].z, route[k + 1].x, route[k + 1].z);
}
const n = graph[0],
  base = 1 + 2 * n;
let count = 0;
for (let i = 0; i < n; i++) {
  const x = graph[1 + i * 2],
    z = graph[2 + i * 2];
  if (x < 4480 || z >= -1600) continue;
  for (let k = graph[base + i]; k < graph[base + i + 1]; k++) {
    const j = graph[base + 1 + n + k],
      X = graph[1 + 2 * j],
      Z = graph[2 + 2 * j];
    if (Z < -1600) continue;
    const t = Math.min(1, (-1584 - z) / (Z - z));
    check(x, z, x + (X - x) * t, z + (Z - z) * t);
    count++;
  }
}
assert(count > 50);
assert.deepEqual(spans(4480, 105000, offshore).length, 4);
for (const c of metros) {
  assert(
    blocksHighway([
      [c.x + 90, -1640],
      [c.x + 110, -1620],
    ]),
  );
  assert(
    blocksHighway([
      [c.x + 250, -1610],
      [c.x + 265, -1601],
    ]),
  );
  assert(
    !blocksHighway([
      [c.x + 250, -1700],
      [c.x + 260, -1680],
    ]),
  );
}
for (const side of [-1, 1])
  assert(
    spans(2470, 2600, localGaps(3185, 0, true, side)).every(
      ([a, b]) => b < 2480 || a > 2480,
    ),
  );
world.free();
console.log(
  "PASS",
  count,
  "inland GPS connections, Bastille departures, seaward barriers and building clearance",
);
