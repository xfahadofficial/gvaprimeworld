import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Group, Vector3 as V } from "three";
import R from "@dimforge/rapier3d-compat";
import { simulation } from "../physics/jolt.js";
import { mountDynamics } from "../physics/mounts.js";
import { unpack, size, step, origin } from "../terrain/atlas.js";
await R.init();
const dt = 1 / 60;
const world = new R.World({ x: 0, y: -9.81, z: 0 });
world.createCollider(
  R.ColliderDesc.cuboid(100, 0.1, 2000).setTranslation(0, -0.1, 0),
);
world.step();
const sim = simulation();
sim.box(new V(100, 0.1, 2000), new V(0, -0.1, 0));
sim.box(new V(13, 0.44, 200), new V(194, -0.44, 0));
for (const kind of ["tank", "bike", "traffic", "boat", "plane"]) {
  const r = { kind, root: new Group(), yaw: 0, turn: 0, v: 0, alt: 0 };
  if (kind === "boat") r.root.position.set(146, -0.83, 55);
  if (kind === "plane") r.root.position.set(194, 0.02, 153);
  r.home = r.root.position.clone();
  const d = mountDynamics(sim, r);
  function run(frames, gas = 0, turn = 0, brake = false, lift = 0) {
    for (let i = 0; i < frames; i++) {
      d.input(world, dt, gas, turn, brake, false, lift);
      sim.step(dt);
      d.sync();
      assert(Number.isFinite(r.speed + r.root.position.y + r.yaw));
    }
  }
  run(60);
  assert(r.speed < 0.1);
  if (kind === "tank") {
    run(60, 0, 1);
    assert(r.yaw > 0.5 && r.speed < 0.1);
    d.reset();
  }
  if (kind === "plane") {
    run(100, 1, 0, false, 1);
    assert(r.alt < 0.1, "low speed stall");
    run(330, 1, 0, false, 1);
    assert(r.alt > 8 && r.climb > 0, "lift");
    run(80, 1, 1, false, -1);
    assert(r.climb < 0 && r.yaw > 0);
  } else {
    run(160, 1);
    assert(r.speed > 25 && Math.abs(r.root.position.x - r.home.x) < 0.02);
    run(30, 1, 1);
    assert(r.yaw > 0.05);
    if (kind === "boat") assert(Math.abs(r.root.position.y + 0.83) < 0.3);
    run(480, 0, 0, true);
    assert(r.speed < 1, kind + " braking " + r.speed);
    run(90, -1);
    assert(r.v < -1);
  }
  d.reset();
  assert(r.speed === 0 && r.alt === 0 && r.root.position.equals(r.home));
  if (kind === "traffic") {
    for (let frame = 0; frame < 600; frame++) {
      d.input(world, dt, 1, 0, false, true, 0);
      sim.step(dt);
      d.sync();
    }
    console.log("Street car boost", r.speed);
    assert(r.speed > 295 && r.speed <= 306); // 195 km/h traffic trim + 110 while active
    assert(r.nitro < 1);
    const peak = r.speed;
    run(60, 1, 1);
    assert(r.speed < peak && r.yaw > 0);
  }
  d.craft.destroy();
  console.log("PASS", kind);
}
// Thin wall at motorway speed exercises Jolt linear-cast contacts.
sim.box(new V(8, 2, 0.05), new V(0, 1, -9));
const car = sim.vehicle(new V(0.92, 0.34, 2), new V(0, 0.61, 0), undefined, {
  mass: 1475,
});
car.setLinvel(new V(0, 0, -77));
for (let i = 0; i < 14; i++) sim.step(dt);
assert(car.translation().z > -8 && car.linvel().z > -2);
car.destroy();
const bytes = await readFile("terrain/west.bin");
const field = unpack(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
);
sim.terrain(field, size, step, new V(origin, 0, origin));
const x = -400,
  h = field[256 * size + 156];
assert(h > 2);
const resting = sim.vehicle(
  new V(0.4, 0.45, 0.4),
  new V(x, h + 2, 0),
  undefined,
  { mass: 350, upright: true },
);
for (let i = 0; i < 150; i++) sim.step(dt);
assert(Math.abs(resting.translation().y - h - 0.45) < 0.16);
console.log(
  "PASS Jolt wall impact and Terrain3D contact",
  resting.translation().y,
);
world.free();
sim.dispose();
