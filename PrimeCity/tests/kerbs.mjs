import assert from "node:assert/strict";
import fs from "node:fs";
import R from "@dimforge/rapier3d-compat";
import { Vector3 as V } from "three";
import { simulation } from "../physics/jolt.js";
import { kerbs } from "../terrain/kerbs.js";
import { metros } from "../terrain/hubs.js";
import { wearTexture } from "../rendering/weathering.js";

const texture = wearTexture().image.data;
assert.deepEqual(texture, wearTexture().image.data);
assert(Math.max(...texture) - Math.min(...texture) > 140);
assert(!kerbs([], []).reserve(3370, -41), "South Beach curved exit");
const corner = kerbs(
  [
    [
      "Main",
      10,
      [
        [0, -40],
        [0, 40],
      ],
    ],
    [
      "Turn",
      8,
      [
        [-40, 0],
        [40, 0],
      ],
    ],
  ],
  [],
);
assert(!corner.reserve(6.2, 3.75), "intersecting road");
assert(corner.reserve(6.2, 12));
assert(!corner.reserve(6.3, 13), "duplicate planting");
assert(!corner.reserve(5.4, 24), "near asphalt");
for (const { id, x, z } of [...metros, { id: "south-beach", x: 0, z: 0 }]) {
  const { roads, buildings } = JSON.parse(
    fs.readFileSync("terrain/" + id + ".json"),
  );
  const layout = kerbs(roads, buildings, x, z);
  let blocked = 0,
    accepted = 0;
  // Exercise independent street candidates against the full road network.
  for (const [, w, points] of roads) {
    if (w < 7) continue;
    const [a, b] = points[0],
      [c, d] = points[1],
      len = Math.hypot(c - a, d - b);
    if (len < 9) continue;
    const dx = (c - a) / len,
      dz = (d - b) / len;
    for (const side of [-1, 1]) {
      const midX = x + (a + c) * 0.5,
        midZ = z + (b + d) * 0.5;
      assert(
        !layout.reserve(midX + dz * w * 0.5 * side, midZ - dx * w * 0.5 * side),
      );
      if (
        layout.reserve(
          midX + dz * (w * 0.5 + 1.22) * side,
          midZ - dx * (w * 0.5 + 1.22) * side,
        )
      )
        accepted++;
      else blocked++;
    }
  }
  console.log(id, { accepted, blocked });
  assert(accepted > 0 && layout.vertices.length === accepted * 90);
}
await R.init();
for (const lamp of [false, true]) {
  const sim = simulation();
  const layout = kerbs([], []);
  layout.reserve(0, 0, lamp);
  const vertices = new Float32Array(layout.vertices);
  sim.mesh(vertices);
  sim.box(new V(12, 0.1, 12), new V(0, -0.1, 0));
  const body = sim.vehicle(
    new V(0.94, 0.48, 2.13),
    new V(0, 0.57, 7),
    undefined,
    { mass: 1450 },
  );
  body.setLinvel(new V(0, 0, -30));
  for (let i = 0; i < 20; i++) sim.step(1 / 60);
  assert(body.translation().z > 1.9, "Jolt car passed through object");
  const world = new R.World({ x: 0, y: 0, z: 0 });
  world.createCollider(
    R.ColliderDesc.trimesh(
      vertices,
      Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i),
    ),
  );
  const person = world.createCollider(
    R.ColliderDesc.capsule(0.6, 0.29).setTranslation(0, 0.91, 2),
  );
  const controller = world.createCharacterController(0.02);
  world.step();
  controller.computeColliderMovement(person, { x: 0, y: 0, z: -4 });
  assert(
    controller.computedMovement().z > -1.7,
    "Rapier pedestrian passed through object",
  );
  console.log(
    lamp ? "Lamp" : "Palm",
    body.translation().z,
    2 + controller.computedMovement().z,
  );
  world.free();
  sim.dispose();
}
