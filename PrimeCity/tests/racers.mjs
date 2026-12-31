import assert from "node:assert/strict";
import { at, length, gateZ } from "../terrain/route.js";
import {
  grid,
  stage,
  advance,
  standings,
  trackPlayer,
} from "../terrain/racers.js";
const field = grid(),
  dt = 1 / 60;
for (let x = 96; x <= 120; x += 0.5) {
  stage(field, { x, z: gateZ }, 20);
  for (const car of field) assert(Math.abs(car.lane - (x - 108)) > 2.75);
  assert.equal(new Set(field.map((c) => c.lane)).size, 3);
}
stage(field, { x: 109, z: gateZ }, 20);
const player = { s: 0, speed: 34, lane: 1, target: 1 };
let braking = false,
  overtakes = 0,
  first = "";
for (let frame = 1; frame <= 7200; frame++) {
  const t = frame * dt;
  const d = t * 34;
  const p = at(d);
  p.x += Math.cos(p.yaw);
  p.z -= Math.sin(p.yaw);
  trackPlayer(player, p, length / 36, Math.floor((36 * d) / length), dt);
  assert(Math.abs(player.s - d) < 0.001);
  advance(field, player, [], dt, t);
  for (const a of field) {
    braking ||= a.braking;
    assert(Math.abs(a.lane) < 10 && a.speed >= 0);
    for (const b of field) {
      if (a === b || a.finish || b.finish) continue;
      assert(Math.abs(a.s - b.s) > 5 || Math.abs(a.lane - b.lane) > 2.2);
    }
  }
  const lead = standings(field, player, t, false)[0];
  if (first && lead !== first) overtakes++;
  first = lead;
}
assert(braking && overtakes >= 2);
assert(field.every((c) => c.passing > 0 && c.finish >= 90 && c.finish <= 120));
assert.equal(standings(field, player, 120, true).at(-1), "YOU");
assert.equal(standings(field, player, 90, true)[0], "YOU");
console.log(
  "PASS three rivals, braking, safe passing and finish order",
  field.map((c) => [c.name, c.finish.toFixed(2), c.passing]),
  overtakes,
);
stage(field, { x: 109, z: gateZ }, 22);
// A stopped car must trigger avoidance while the next lane remains clear.
const obstacle = {
  s: 45,
  speed: 0,
  lane: field[0].lane,
  target: field[0].lane,
};
for (let frame = 1; frame <= 300; frame++) {
  advance(field, player, [obstacle], dt, frame * dt);
  for (const c of field)
    assert(Math.abs(c.s - 45) > 5 || Math.abs(c.lane - obstacle.lane) > 2.2);
}
assert(field[0].s > 60);
console.log("PASS stationary traffic avoided");
