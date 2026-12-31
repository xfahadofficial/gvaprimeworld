import assert from "node:assert/strict";
import { patrolStart, patrolTick } from "../patrol.js";
import { at, length, grade } from "../terrain/route.js";
const dt = 1 / 60,
  distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
for (const pos of [
  { x: 0, z: 59 },
  { x: 3, z: 57 },
  { x: -81, z: 2 },
  { x: 109, z: 385 },
  at(1650),
]) {
  const start = patrolStart(pos);
  assert(distance(start, pos) > 47);
  let q = start;
  for (let i = 0; i < 540; i++) {
    const p = patrolTick(start.driver, dt, pos, 3);
    const travel = distance(q, p);
    assert(travel < 0.36);
    assert(Math.abs(q.speed - p.speed) <= 10 * dt + 1e-7);
    if (travel > 1e-5)
      assert(angle(p.yaw, Math.atan2(q.x - p.x, q.z - p.z)) < 0.2);
    q = p;
  }
  assert(
    distance(q, pos) > 4 && distance(q, pos) < 4.6 && q.speed < 0.03,
    JSON.stringify({ pos, q }),
  );
}
assert(!patrolStart({ x: 211, z: 430 }));
assert(!patrolStart({ x: 194, z: 153 }));
const incident = patrolStart({ x: 2, z: 61 });
let prev = incident,
  highestTurn = 0;
for (let i = 0; i < 5000; i++) {
  const goal =
    i < 1200
      ? { x: 96, z: 0 }
      : i < 2100
        ? { x: 108, z: -98 }
        : { x: 3, z: -109 };
  const p = patrolTick(incident.driver, dt, goal, i < 3600 ? 4 : 0);
  highestTurn = Math.max(highestTurn, angle(p.yaw, prev.yaw));
  assert(distance(prev, p) < 0.41);
  if (i === 3480) assert(distance(p, goal) < 7, JSON.stringify(p));
  prev = p;
}
assert(highestTurn < 0.22);
for (let s = 0; s < length; s += 20) {
  const source = patrolStart(at(s));
  assert(source);
  assert(Math.abs(source.y - grade(source.x)) < 0.06);
}
console.log(
  "PASS directed approaches, lane heading, graded highway, bay exclusion, acceleration and stop gap",
  highestTurn,
);
