import assert from "node:assert/strict";
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  ShaderLib,
} from "three";
import { bindShell, startImpact, finishImpact, repair } from "../damage.js";
import { engineMix } from "../soundscape.js";
const car = new Group(),
  panel = new Mesh(new BoxGeometry(2, 1, 4), new MeshStandardMaterial());
car.add(panel);
const velocity = new Vector3(0, 0, -13);
const body = { linvel: () => velocity, rotation: () => new Quaternion() };
const state = { inside: true, health: 100 },
  dt = 1 / 60;
const damage = bindShell(body, car, 4.5);
const shader = { ...ShaderLib.standard, uniforms: {} };
panel.material.onBeforeCompile(shader);
assert(shader.vertexShader.includes("vPanelHit ="));
assert(shader.fragmentShader.includes("scraped"));
let before = startImpact(state, body, null, dt);
velocity.set(0, 0, 0);
finishImpact(state, body, null, before, dt);
assert(damage.zones.x > 0 && damage.zones.z === 0);
assert.equal(shader.uniforms.crushZones.value, damage.zones);
velocity.set(12, 0, 0);
before = startImpact(state, body, null, 0.3);
velocity.set(0, 0, 0);
finishImpact(state, body, null, before, dt);
assert(damage.zones.w > 0 && damage.zones.x > 0);
const next = { ...body };
assert.equal(bindShell(next, car, 4.5), damage);
repair(state);
assert.deepEqual(damage.zones.toArray(), [0, 0, 0, 0]);
const idle = engineMix({ rpm: 950 }),
  throttle = engineMix({ rpm: 950, throttle: 1 }),
  fast = engineMix({ rpm: 6100, throttle: 1 });
assert(
  throttle.order > idle.order &&
    throttle.level > idle.level &&
    throttle.cutoff > idle.cutoff,
);
assert(fast.order > throttle.order);
console.log(
  "PASS directional dents, model swaps, repairs, throttle gain, firing order and pitch",
);
