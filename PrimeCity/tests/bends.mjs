import assert from "node:assert/strict";
import { simulation } from "../physics/jolt.js";
import { Vector3 as V } from "three";
import R from "@dimforge/rapier3d-compat";
import {
  bends,
  ramps,
  junctionGeometry,
  straightLinks,
} from "../terrain/bends.js";
import { steeringLimit } from "../physics/steering.js";
import { handling } from "../handling.js";
await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 });
const sim = simulation();
for (const [x, z, w, d] of straightLinks) {
  world.createCollider(
    R.ColliderDesc.cuboid(w / 2, 0.5, d / 2).setTranslation(x, -0.5, z),
  );
  sim.box(new V(w / 2, 0.5, d / 2), new V(x, -0.5, z));
}
const geometry = junctionGeometry();
for (const { triangles, rails } of geometry) {
  const pos = Float32Array.from(triangles);
  sim.mesh(pos);
  world.createCollider(
    R.ColliderDesc.trimesh(
      pos,
      Uint32Array.from({ length: pos.length / 3 }, (_, i) => i),
    ),
  );
  assert(rails.length > 0);
}
// Northern airport connectors are generated per-city inside coastalHighway.
for (const x of [30000, 59000, 83000])
  world.createCollider(
    R.ColliderDesc.cuboid(9, 1, 100).setTranslation(x, -1, -1700),
  );
world.step();
function height(x, z) {
  const ray = new R.Ray({ x, y: 13, z }, { x: 0, y: -1, z: 0 });
  const hit = world.castRay(ray, 15, true);
  assert(hit, "Road gap at " + x + " " + z);
  return 13 - hit.timeOfImpact;
}
for (const path of bends) {
  for (let i = 0; i < path.length - 1; i++) {
    const [x, z] = path[i],
      dx = path[i + 1][0] - x,
      dz = path[i + 1][1] - z,
      l = Math.hypot(dx, dz);
    for (const offset of [-15, -7, 0, 7, 15])
      for (const t of [0.05, 0.5, 0.95])
        assert(
          Math.abs(
            height(
              x + dx * t - (dz * offset) / l,
              z + dz * t + (dx * offset) / l,
            ),
          ) < 0.01,
        );
  }
}
for (const ramp of ramps) {
  for (const [x, z] of ramp) {
    if (x < 1000) continue;
    assert(Math.abs(height(x, z)) < 0.01);
  }
}
let last = 0;
for (let z = -415; z < -227; z++) {
  const y = height(592, z);
  assert(y >= last - 0.001 && y - last < 0.11);
  last = y;
}
assert(Math.abs(last - 10) < 0.01);
assert.equal(Math.round((steeringLimit(0) * 180) / Math.PI), 83);
assert(steeringLimit(200) < 0.13);
console.log(
  "PASS 2 swept turns, interchanges, graded airport bridge and steering range",
);
const body = sim.vehicle(
  new V(0.94, 0.34, 2.13),
  new V(4324, 0.58, -705),
  undefined,
  { mass: 1450 },
);
const wheels = Array.from({ length: 4 }, (_, i) => ({
  x: (i % 2 ? 1 : -1) * 0.82,
  z: i < 2 ? -1.14 : 1.5,
  spin: 0,
  spring: i < 2 ? 39000 : 36000,
  damper: 4300,
}));
const d = { gear: 1, steer: 0, rpm: 900 },
  car = handling(world, body, wheels, d);
for (let i = 0; i < 240; i++) {
  car.step(i < 45 ? 0 : 1, 1, false, false, false, 1 / 60);
  sim.step(1 / 60);
  if (i === 44) assert(d.steer > 1.33);
}
console.log("Parking test", d.speed, body.rotation().y);
assert(d.speed > 3 && Math.abs(body.rotation().y) > 0.15);
// Measure actual chassis travel with boost held, then turn without lifting.
car.reset();
body.setTranslation(new V(4324, 0.58, -225));
body.setRotation({ x: 0, y: 0, z: 0, w: 1 });
body.setAngvel(new V());
body.setLinvel(new V());
let peak = 0;
for (let i = 0; i < 2200 && body.translation().z > -1428; i++) {
  car.step(1, 0, false, true, false, 1 / 60);
  sim.step(1 / 60);
  peak = Math.max(peak, -body.linvel().z * 3.6);
}
console.log(
  "Boosted straight and corner entry",
  peak,
  d.speed,
  body.translation(),
);
assert(peak > 300 && d.speed < 120 && body.translation().z <= -1428);
// Enter the northbound approach at 216 km/h and hold full throttle.
car.reset();
body.setTranslation(new V(4324, 0.58, -1100));
body.setRotation({ x: 0, y: 0, z: 0, w: 1 });
body.setAngvel(new V());
body.setLinvel(new V(0, 0, -60));
d.gear = 5;
for (let i = 0; i < 700 && body.translation().z > -1428; i++) {
  car.step(1, 0, false, false, false, 1 / 60);
  sim.step(1 / 60);
}
assert(body.translation().z <= -1428);
console.log("Bend entry speed", d.speed);
assert(d.speed > 90 && d.speed < 120);
// Pulse the same digital steering as keyboard drivers and verify the whole
// bend is supported without clipping either side of the deck.
let maxError = 0;
for (let i = 0; i < 650 && body.translation().x < 4480; i++) {
  const pos = body.translation();
  const t = Math.atan2(-1428 - pos.z, 4480 - pos.x);
  const angle = t + 0.15;
  const dx = 4480 - 156 * Math.cos(angle) - pos.x,
    dz = -1428 - 156 * Math.sin(angle) - pos.z;
  const rot = body.rotation();
  const heading = 2 * Math.atan2(rot.y, rot.w);
  const delta = Math.atan2(-dx, -dz) - heading;
  const steer = Math.abs(delta) > 0.045 ? Math.sign(delta) : 0;
  car.step(1, steer, false, false, false, 1 / 60);
  sim.step(1 / 60);
  maxError = Math.max(
    maxError,
    Math.abs(Math.hypot(pos.x - 4480, pos.z + 1428) - 156),
  );
  assert(pos.y > 0.3 && pos.y < 0.96);
}
console.log("Curve deviation", maxError);
assert(body.translation().x >= 4480);
assert(maxError < 13);
world.free();
sim.dispose();
