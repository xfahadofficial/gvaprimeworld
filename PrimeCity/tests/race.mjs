import {
  at,
  length,
  offset,
  gateZ,
  isPaved,
  corridor,
} from "../terrain/route.js";
import { tickRace, raceState as r } from "../terrain/race.js";
import assert from "node:assert/strict";
assert(Math.abs(at(0).z - gateZ) < 1e-6);
assert.equal(at(0).x, 108);
for (let i = 0; i < length; i += 2) {
  const p = at(i);
  assert(Math.abs(offset(p.x, p.z)) < 0.001 && isPaved(p.x, p.z));
  assert(Math.abs(corridor(p.x, p.z, 120) - p.y) < 0.1);
  assert(Math.hypot(at(i + 2).x - p.x, at(i + 2).z - p.z) < 2.01);
}
for (let i = -10; i < Math.ceil(length); i++) tickRace(1 / 60, at(i), true);
assert(r.active && r.progress === 35);
tickRace(1 / 60, at(Math.ceil(length)), true);
assert(r.best > 70 && !r.active);
tickRace(1 / 60, at(-22), true);
tickRace(1 / 60, at(1), true);
assert(r.active);
assert.equal(tickRace(1 / 60, at(1600), true), "abandon");
console.log("PASS 36 ordered gates, shortcuts and continuous route", length);
