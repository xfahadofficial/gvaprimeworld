import assert from "node:assert/strict";
import { route, contract, newCase } from "./dispatch.js";
const h = newCase(),
  p = { x: 0, z: 56 },
  q = { x: 108, z: 55 };
h.report(p, 1);
h.tick(1, q, false);
assert.equal(h.stars, 0);
h.report(p, 1);
h.tick(1.3, q, false);
assert.equal(h.stars, 1);
assert.deepEqual(h.last, p);
for (let i = 0; i < 15; i++) h.report(p, 1);
assert.equal(h.stars, 1);
h.tick(7, q, true);
assert.deepEqual(h.last, q);
h.tick(4, p, false);
assert.deepEqual(h.last, q);
h.report(p, 3, true);
assert.equal(h.stars, 3);
for (let i = 0; i < 4; i++) {
  h.tick(6, p, true);
  h.report(p, 2, true);
}
assert.equal(h.stars, 6);
assert.equal(h.tick(27, q, false), "clear");
assert.equal(h.stars, 0);
const path = route(p, q);
assert.deepEqual(
  path.map(({ x, z }) => [x, z]),
  [
    [0, 56],
    [0, 108],
    [108, 108],
    [108, 55],
  ],
);
const delivery = contract(0),
  step = (c, dt = 1, driving = true, speed = 0, hot = false) =>
    c.tick(dt, c.goal, driving, speed, hot);
assert.equal(step(delivery), undefined);
assert.equal(step(delivery, 1, false), "next");
assert.equal(step(delivery, 1, true, 33), undefined);
assert.equal(step(delivery), "paid");
assert.equal(step(delivery), undefined);
const trial = contract(1);
step(trial, 1000);
assert.equal(trial.left, 55);
assert.equal(step(trial, 56), "expired");
const win = contract(1);
for (let i = 0; i < 5; i++) assert.equal(step(win, 10), "next");
assert.equal(step(win, 7), "paid");
const escape = contract(2);
assert.equal(step(escape), "alarm");
assert.equal(step(escape, 1, true, 0, true), undefined);
assert.equal(step(escape), "paid");
console.log(
  "PASS · witness, pursuit, cooldown, escape, routes, payouts, parking and timer",
);
