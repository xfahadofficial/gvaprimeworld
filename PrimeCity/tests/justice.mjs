import assert from "node:assert/strict";
import { Vector3 as V, Quaternion } from "three";
import { newCase } from "../dispatch.js";
import { patrolContact, recover, repair } from "../damage.js";
import R from "@dimforge/rapier3d-compat";
import { sim, stepWorld, streetFaces } from "../physics/world.js";

const dt = 1 / 60;
const incident = newCase();
for (let i = 0; i < 10; i++) {
  incident.report({ x: 1, z: 0 }, 1, true);
  incident.tick(6, { x: 9, z: 0 }, true);
}
assert.equal(incident.stars, 6);
assert.equal(incident.tick(27, { x: 30, z: 120 }, false), "clear");
const state = {
  inside: true,
  health: 100,
  wanted: 1,
  vehicleSpeed: 22,
};
for (let i = 0; i < 200; i++) patrolContact(state, dt, true);
assert.equal(state.vehicleSpeed, 22);
assert.equal(state.arrest, 0);
assert.ok(state.health > 0 && state.health < 100);
state.vehicleSpeed = 0;
for (let i = 0; i < 90; i++) patrolContact(state, dt, true);
assert(state.arrest > 0.4 && state.arrest < 1);
patrolContact(state, dt, false);
assert.equal(state.arrest, 0);
for (let i = 0; i < 175; i++) patrolContact(state, dt, true);
assert.equal(state.health, 0);
assert.equal(state.downCause, "police");
recover(state);
state.health = 80;
state.inside = false;
state.move = "Hands up";
patrolContact(state, dt, true);
assert.equal(state.downCause, "police");
recover(state);
state.health = 80;
state.wanted = 0;
for (let i = 0; i < 610; i++) patrolContact(state, dt, false);
assert.equal(state.health, 100);
console.log("PASS lost patrol, damage, recovery and close arrest");

const testCar = sim.vehicle(
  new V(0.94, 0.34, 2.11),
  new V(0, 0, 0),
  new Quaternion(),
  { mass: 1450 },
);
const obstacle = {
  type: "traffic",
  siren: [],
  collider: {
    halfExtents: () => new V(2, 10, 1),
    translation: () => new V(0, 0, -8),
    rotation: () => new Quaternion(),
  },
};
const step = (n) => {
  for (let i = 0; i < n; i++)
    stepWorld(dt, [obstacle], [], [], null, state, testCar);
};
state.inside = true;
const start = (speed) => {
  testCar.setTranslation(new V(0, 0, 0));
  testCar.setLinvel(new V(0, 0, -speed));
  testCar.setAngvel(new V());
  testCar.setRotation(new Quaternion());
};
start(30);
step(28);
assert(testCar.translation().z < -13 && testCar.linvel().z < -29);
assert.equal(state.vehicleHealth, 100);
assert.equal(state.impactId, undefined);
console.log("PASS patrol imposes no block, collision or braking");
obstacle.siren = null;
start(24);
step(18);
assert(testCar.translation().z > -6);
assert(state.health < 100 && state.health > 0);
assert(state.vehicleHealth < 55 && state.vehicleHealth > 0);
assert(state.impact > 0);
assert.equal(state.impactId, 1);
repair(state);
assert.equal(state.vehicleHealth, 100);
assert.equal(state.impact, 0);
start(0);
step(34);
assert.equal(state.vehicleHealth, 100);
start(72);
step(8);
assert.equal(state.health, 0);
assert.equal(state.downCause, "crash");
recover(state);
assert.equal(state.vehicleHealth, 100);
// A real Rapier capsule (not a cuboid) must also block the Jolt car.
await R.init();
const world = new R.World(new V(0, -9.81, 0));
const pedestrian = world.createCollider(
  R.ColliderDesc.capsule(0.59, 0.28).setTranslation(0, 0.9, -8),
);
const npc = { type: "npc", collider: pedestrian };
state.health = 100;
start(70);
testCar.setTranslation(new V(0, 0.78, 0));
for (let i = 0; i < 8; i++) stepWorld(dt, [npc], [], [], null, state, testCar);
assert(testCar.translation().z > -6, "car passed through civilian");
const wall = Float32Array.from([
  6, 0, -8, 6, 8, -8, -6, 8, -8, 6, 0, -8, -6, 8, -8, -6, 0, -8,
]);
sim.mesh(streetFaces(wall));
for (const sign of [1, -1]) {
  start(65 * sign);
  testCar.setTranslation(new V(0, 0.8, -8 + 8 * sign));
  for (let i = 0; i < 9; i++) stepWorld(dt, [], [], [], null, state, testCar);
  assert(sign * (testCar.translation().z + 8) > 1.8, "car crossed facade");
}
const hero = world.createRigidBody(
  R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.9, 0),
);
const capsule = world.createCollider(R.ColliderDesc.capsule(0.55, 0.34), hero);
const controller = world.createCharacterController(0.012);
controller.enableAutostep(0.28, 0.24, true);
function sprint() {
  hero.setTranslation(new V(0, 0.9, 0), true);
  world.step();
  for (let i = 0; i < 90; i++) {
    controller.computeColliderMovement(capsule, new V(0, 0, -7.75 * dt));
    hero.setNextKinematicTranslation(
      new V().copy(hero.translation()).add(controller.computedMovement()),
    );
    world.step();
  }
  return hero.translation().z;
}
const stopped = sprint();
assert(stopped > -7.5 && stopped < -7, "player passed through civilian");
world.removeCollider(pedestrian, true);
world.createCollider(
  R.ColliderDesc.trimesh(wall, Uint32Array.from([0, 1, 2, 3, 4, 5])),
);
const blocked = sprint();
assert(blocked > -7.75 && blocked < -7.5, "player crossed facade");
world.free();
console.log(
  "PASS Jolt at 234+ km/h and Rapier sprint against NPCs and facades",
);
testCar.destroy();
sim.dispose();
console.log(
  "PASS Jolt traffic impact, collision damage, repair and crash recovery",
);
