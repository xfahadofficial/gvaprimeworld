import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Group, Vector3 as V } from "three";
import R from "@dimforge/rapier3d-compat";
import { simulation } from "../physics/jolt.js";
import { mountDynamics } from "../physics/mounts.js";
import {
  arrivals,
  apronEast,
  taxiways,
  arrivalPaint,
  circuit,
  occupiesAirfield,
} from "../terrain/airfield.js";
import { hubs, onRunway } from "../terrain/hubs.js";
const beach = JSON.parse(readFileSync("terrain/south-beach.json"));
const removed = beach.buildings.filter(([, pts]) =>
  occupiesAirfield(pts, hubs),
);
assert(
  removed.length === 2,
  "Two former waterfront tower footprints overlap the airport",
);
const pose = {};
for (let t = 0; t < 52; t += 0.04) {
  circuit(t, pose);
  assert(pose.x > apronEast + 55 && pose.y > 85);
  assert(Math.abs(pose.bank) < 0.97);
}
let lamps = 0;
arrivalPaint((x, y, z, w, h, d, tint, lit, body) => {
  assert(
    !body &&
      x + w / 2 < apronEast &&
      Math.abs(z) + d / 2 < 540 &&
      y + h / 2 < 0.15,
  );
  if (lit) lamps++;
});
assert(lamps > 100);
await R.init();
const sim = simulation(),
  dt = 1 / 60;
const world = new R.World({ x: 0, y: -9.81, z: 0 });
const half = new V((400 + apronEast) / 2, 1, 540);
for (const [, x, z] of hubs) {
  const p = new V(x + apronEast - half.x, -1, z);
  sim.box(half, p);
  world.createCollider(
    R.ColliderDesc.cuboid(half.x, 1, 540).setTranslation(p.x, -1, p.z),
  );
}
world.step();
for (const [name, x, z] of hubs) {
  const r = {
    kind: "plane",
    power: 1,
    root: new Group(),
    yaw: 0,
    turn: 0,
    v: 0,
    alt: 0,
  };
  r.root.position.set(x + 70, 0.025, z + 290);
  const fly = mountDynamics(sim, r);
  function tick(gas, brake, lift) {
    fly.input(world, dt, gas, 0, brake, false, lift);
    sim.step(dt);
    fly.sync();
  }
  for (let i = 0; i < 7; i++) {
    fly.reset(new V(x + 70 + 50 * i, 0.025, z + 290));
    for (let f = 0; f < 360; f++) tick(1, false, 1);
    assert(r.alt > 9 && r.root.position.z > z - 520, name + " take-off " + i);
  }
  for (const v of taxiways)
    for (let u = 45; u <= arrivals; u += 5)
      assert(onRunway({ x: x + u, z: z + v }));
  for (const end of [1, -1]) {
    fly.reset(new V(x + arrivals, 20, z + end * 495), end === 1 ? 0 : Math.PI);
    fly.craft.setLinvel(new V(0, -2, -38 * end));
    for (let f = 0; f < 750; f++) tick(0, r.grounded, -1);
    assert(
      r.grounded && r.speed < 1 && onRunway(r.root.position),
      name + " landing " + end,
    );
  }
  console.log(name, "all 7 departure lanes, taxi links and 2 landings passed");
  fly.craft.destroy();
}
world.free();
sim.dispose();
