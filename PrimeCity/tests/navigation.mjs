import {
  streetRoute,
  useRoads,
  itinerary,
  advanceRoute,
} from "../terrain/guidance.js";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
useRoads(
  new Int32Array(gunzipSync(fs.readFileSync("terrain/navigation.gz")).buffer),
);
const start = { x: 2, z: 57 };
for (const target of [
  { x: 108, z: 8 },
  { x: -108, z: 0 },
  { x: 2356, z: -355 },
  { x: 30000, z: -24000 },
  { x: 59000, z: -9600 },
  { x: 83000, z: -12400 },
]) {
  const t = performance.now(),
    plan = itinerary(start, target),
    g = advanceRoute(plan, start);
  console.log(
    target.x,
    Math.round(performance.now() - t),
    plan.line.length,
    Math.round(g.distanceLeft),
    g.action,
    g.next,
    plan.line.at(-1),
  );
  assert(plan.line.length > 1);
  if (target.x === 108) assert.match(g.action, /right/);
  if (target.x === -108) assert.match(g.action, /left/);
  assert(g.distanceLeft > 0);
}
