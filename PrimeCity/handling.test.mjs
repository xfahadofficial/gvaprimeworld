import R from "@dimforge/rapier3d-compat";
import { handling } from "./handling.js";
import assert from "node:assert/strict";
await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 }),
  dt = 1 / 60;
world.timestep = dt;
world.createCollider(
  R.ColliderDesc.cuboid(500, 0.1, 500).setTranslation(0, -0.1, 0),
);
const body = world.createRigidBody(
  R.RigidBodyDesc.dynamic().setTranslation(0, 0.65, 0).setAngularDamping(1.7),
);
world.createCollider(
  R.ColliderDesc.cuboid(0.94, 0.34, 2.13).setMass(1450),
  body,
);
const wheels = Array.from({ length: 4 }, (_, i) => ({
  x: (i % 2 ? 1 : -1) * (i < 2 ? 0.845 : 0.816),
  z: i < 2 ? -1.14 : 1.5,
  spin: 0,
  spring: i < 2 ? 39000 : 36000,
  damper: 4300,
}));
const d = { gear: 1, steer: 0, rpm: 900 },
  car = handling(world, body, wheels, d);
function run(n, throttle = 0, steer = 0, drift = false) {
  for (let i = 0; i < n; i++) {
    car.step(throttle, steer, drift, false, false, dt);
    world.step();
  }
  console.log(
    n,
    throttle,
    steer,
    Math.round(d.speed),
    "km/h",
    d.gear,
    body.translation(),
    body.rotation().y,
    d.slip,
  );
  assert.ok(body.translation().y > 0.35 && body.translation().y < 1);
}
run(90);
run(245, 1);
assert.ok(d.speed > 85 && Math.abs(body.translation().x) < 0.18);
run(180, -1);
assert.ok(d.reverse && body.linvel().z > 0);
run(225, 1);
run(36, 1, 1);
assert.ok(body.rotation().y > 0);
run(27, 1, 1, true);
run(120, 1);
assert.ok(d.slip < 0.14);
world.free();
