import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Vector3 as V } from "three";
import R from "@dimforge/rapier3d-compat";
import { simulation } from "../physics/jolt.js";
import { handling } from "../handling.js";
import { setup } from "../physics/tuning.js";
import { spawnClear, shouldYield } from "../terrain/clearance.js";
import { forecast, climate } from "../rendering/climate.js";
const origin = new V(),
  velocity = new V(0, 0, -88);
const sight = { view: new V(0, 0, -1), velocity, driving: true };
assert(!spawnClear(origin, 3, -260, sight));
assert(!spawnClear(origin, 4, 5, sight));
assert(spawnClear(origin, 12, 70, sight));
assert(shouldYield(origin, velocity, new V(8, 0, -60), new V(-1, 0, 0), 12));
assert(!shouldYield(origin, velocity, new V(8, 0, -60), new V(1, 0, 0), 12));
assert.equal(forecast(0).rain, 0);
assert.equal(forecast(420).rain, 1);
assert(forecast(1050).haze > 0.7);
await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 }),
  sim = simulation();
const base = new V(12300, -0.1, 0);
world.createCollider(
  R.ColliderDesc.cuboid(30, 0.1, 5000).setTranslation(base.x, base.y, 0),
);
sim.box(new V(30, 0.1, 5000), base);
world.step();
const src = (await readFile("fleet.js", "utf8"))
  .split("export const fleet = [")[1]
  .split("];")[0];
const roster = [
  ...src.matchAll(/\[\s*"([^"]+)",\s*(?:assets.car|"[^"]+"),\s*([\d.]+),/g),
];
assert(roster.length >= 23);
for (const [, name, size] of roster) {
  const tune = setup(name);
  const body = sim.vehicle(
    new V(0.94, 0.34, +size * 0.455),
    new V(base.x, 0.58, 0),
    undefined,
    tune,
  );
  const wheels = Array.from({ length: 4 }, (_, i) => ({
    x: i % 2 ? 0.82 : -0.82,
    z: (i < 2 ? -0.29 : 0.29) * size,
    spin: 0,
    spring: ((i < 2 ? 39000 : 36000) * tune.mass) / 1450,
    damper: (4300 * tune.mass) / 1450,
  }));
  const d = { gear: 1, steer: 0, rpm: 900, tune },
    car = handling(world, body, wheels, d);
  for (let i = 0; i < 1950; i++) {
    car.step(1, 0, false, false, false, 1 / 60);
    sim.step(1 / 60);
  }
  console.log(name, d.speed.toFixed(2));
  assert(Math.abs(tune.maxKmh - d.speed) < 1, name);
  for (let i = 0; i < 360; i++) {
    car.step(1, 0, false, true, false, 1 / 60);
    sim.step(1 / 60);
  }
  assert(d.speed > tune.maxKmh + 100, name + " nitro " + d.speed);
  assert(d.nitro < 45 && d.nitro > 35);
  body.destroy();
}
sim.dispose();
world.free();
