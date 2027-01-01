import { connectSteering } from "./rendering/column.js";
import { emitter as indicatorLight } from "./rendering/light.js";
import { headlights, beamNames } from "./rendering/headlights.js";
import { bindShell } from "./damage.js";
import { lite } from "./quality.js";
import { sim } from "./physics/world.js";
import { setup } from "./physics/tuning.js";
import { emitter } from "./rendering/light.js";
import { handling } from "./handling.js";
import { detail } from "./detail.js";
import { fleet, vehicle } from "./fleet.js";
import { release, shadow } from "./core.js";
import { T, R, V, scene, world, keys as k, pressed, clamp } from "./core.js";
import { assets as a } from "./config.js";
export const car = new T.Group(),
  proxy = world.createRigidBody(
    R.RigidBodyDesc.kinematicPositionBased().setTranslation(3.1, 0.65, 57.5),
  );
export let body = sim.vehicle(
  new V(0.94, 0.34, 2.13),
  new V(3.1, 0.65, 57.5),
  undefined,
  { mass: 1450 },
);
scene.add(car);
export const hull = world.createCollider(
  R.ColliderDesc.cuboid(0.94, 0.34, 2.13).setMass(1450),
  proxy,
);
shadow(car, 3.8, 6.6, -0.53);
car.position.copy(body.translation());
export const dash = {
  speed: 0,
  rpm: 900,
  gear: 1,
  manual: false,
  slip: 0,
  steer: 0,
};
const wheels = a.wheels.map((name, i) => ({
  name,
  x: i % 2 ? 0.83 : -0.83,
  z: i < 2 ? -1.36 : 1.36,
  spring: i < 2 ? 39000 : 36000,
  damper: 4300,
  spin: 0,
}));

export let selection = 0;
let activeModel, tail;
const blinkers = [];

function mount(m, id) {
  detail(m, lite ? "driver" : false);
  activeModel = m;
  selection = id;
  tail = m.getObjectByName(
    "modelSM_RearKit_0000_001_SM_RearKit_0000_MAT_Carpaint_ROSSO_CORSA_005_modelMAT_Lights1_0",
  )?.material;
  const [name, file, length, yaw] = fleet[id],
    nodes = m.userData.wheelNames || [];
  hull.setHalfExtents(new V(0.94, 0.34, length * 0.455));
  dash.signal = 0;
  dash.engineOff = false;
  for (const b of blinkers) b.removeFromParent();
  blinkers.length = 0;
  for (const sign of [-1, 1])
    for (const end of [-1, 1]) {
      const lamp = indicatorLight(car, 0xff9d13, 0.5, 0.22);
      lamp.position.set(sign * 0.75, 0.04, end * length * 0.485);
      blinkers.push(lamp);
    }
  const tune = (dash.tune = setup(name));
  const next = sim.vehicle(
    new V(0.94, 0.34, length * 0.455),
    body.translation(),
    body.rotation(),
    tune,
  );
  next.setLinvel(body.linvel());
  body.destroy();
  body = next;
  for (const [i, w] of wheels.entries()) {
    w.spring = ((i < 2 ? 39000 : 36000) * tune.mass) / 1450;
    w.damper = (4300 * tune.mass) / 1450;
  }
  physics = handling(world, body, wheels, dash);
  m.position.set(0, -0.545, 0);
  m.rotation.set(0, 0, 0);
  car.add(m);
  connectSteering(car);
  car.updateMatrixWorld(true);
  for (const [i, w] of wheels.entries()) {
    w.hub = null;
    w.spin = 0;
    w.x = i % 2 ? 0.82 : -0.82;
    w.z = (i < 2 ? -0.29 : 0.29) * length;
    const n = nodes[i] && m.getObjectByName(nodes[i]);
    if (!n) continue;
    const p = m.worldToLocal(new T.Box3().setFromObject(n).getCenter(new V()));
    if (!Number.isFinite(p.x) || Math.abs(p.x) < 0.48 || Math.abs(p.z) < 0.6)
      continue;
    const front = i < 2;
    if (front ? p.z >= 0 : p.z <= 0) continue;
    w.x = p.x;
    w.z = p.z;
    w.hub = new T.Group();
    w.hub.userData.rotatingHub = true;
    m.add(w.hub);
    w.hub.position.copy(p);
    w.base = p.y;
    w.hub.attach(n);
  }
  bindShell(body, m, length);
  tailLight.position.z = length / 2 + 0.42;
}
export async function selectCar(id) {
  if (fleet[id]?.unlisted) throw Error("Left-hand cockpit required");
  const m = await vehicle(id);
  if (m.userData.fallback) {
    release(m);
    throw Error("Missing car interior");
  }
  release(activeModel);
  mount(m, id);
  return m.userData.report || (m.userData.fallback ? "Fallback car" : null);
}
export function wheelState() {
  return wheels.map((w) => ({
    x: w.x,
    z: w.z,
    angle: w.hub?.rotation.y,
    spin: w.hub?.rotation.x,
    bound: !!w.hub,
  }));
}
export function exchange(lot) {
  const { m, id, collider } = lot,
    position = m.position.clone(),
    rotation = m.quaternion.clone();
  // Exchange the parked model and the active rigid body, leaving the old car behind.
  lot.id = selection;
  lot.m = activeModel;
  for (const w of wheels)
    if (w.hub) {
      const n = w.hub.children[0];
      w.hub.rotation.set(0, 0, 0);
      w.hub.position.y = w.base;
      activeModel.attach(n);
      w.hub.removeFromParent();
    }
  scene.add(activeModel);
  activeModel.position.copy(car.position);
  activeModel.position.y = 0.014;
  activeModel.quaternion.setFromAxisAngle(
    new V(0, 1, 0),
    new T.Euler().setFromQuaternion(car.quaternion, "YXZ").y,
  );
  collider.setTranslation(new V(car.position.x, 0.58, car.position.z));
  collider.setRotation(activeModel.quaternion);
  collider.setHalfExtents(new V(0.99, 0.57, fleet[selection][2] / 2));
  position.y = 0.59;
  physics.reset();
  body.setTranslation(position, true);
  body.setRotation(rotation, true);
  body.setLinvel(new V(), true);
  body.setAngvel(new V(), true);
  rememberRoad(position, rotation);
  car.position.copy(position);
  car.quaternion.copy(rotation);
  mount(m, id);
}

// Keep beams outside the shell so paint and road still light up when the
// cockpit camera hides the exterior. The lenses follow the visible chassis.
const illuminate = headlights(scene);
const tailLight = new T.PointLight(0xff1325, 0, 8);
const rearRig = new T.Group();
scene.add(rearRig);
rearRig.add(tailLight);
const brakeLamps = [-1, 1].map((side) => {
  const bulb = emitter(tailLight, 0xff1d13, 0.67, 0.32);
  bulb.position.set(side * 0.68, 0.305, -0.46);
  return bulb;
});
const jets = [-1, 1].map((side) => {
  const flare = emitter(car, 0x5dbeff, 0.42, 0.51);
  flare.position.set(side * 0.48, -0.15, 2.4);
  return flare;
});
dash.beam = 1;
export function cycleBeams() {
  dash.beam = (dash.beam + 1) % 3;
  dash.lights = dash.beam !== 0;
  return beamNames[dash.beam];
}
export function syncLamps(ride) {
  if (["traffic", "bike"].includes(ride?.kind))
    illuminate(ride.root, ride.root, 0, dash.beam, ride.kind === "bike");
  else illuminate(car, activeModel, -0.545, ride ? 0 : dash.beam);
  rearRig.position.copy(car.position);
  rearRig.quaternion.copy(car.quaternion);
  if (!car.visible || ride) {
    tailLight.intensity = 0;
    for (const bulb of brakeLamps) bulb.visible = false;
  }
}
export function syncCar() {
  proxy.setNextKinematicTranslation(body.translation());
  proxy.setNextKinematicRotation(body.rotation());
}
let physics = handling(world, body, wheels, dash);
export const carReady = selectCar(0);
// A single transparent point batch handles mist and tire smoke.
const count = 64,
  positions = new Float32Array(count * 3),
  life = new Float32Array(count),
  smoke = new Float32Array(count);
const cloudGeo = new T.BufferGeometry();
for (const [name, array, size] of [
  ["position", positions, 3],
  ["life", life, 1],
  ["smoke", smoke, 1],
])
  cloudGeo.setAttribute(name, new T.BufferAttribute(array, size));
const cloud = new T.Points(
  cloudGeo,
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float life,smoke; varying float age,kind;
 void main(){age=life;kind=smoke;vec4 p=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*p;gl_PointSize=clamp((1.15-age)*(1.+.65*kind)*340./max(.2,-p.z),1.,154.);}`,
    fragmentShader: `varying float age,kind;
 void main(){float r=length(gl_PointCoord-.5);float alpha=(1.-smoothstep(.0,.5,r))*max(age,0.);
 gl_FragColor=vec4(mix(vec3(.66,.86,1.),vec3(.88,.84,.82),kind),alpha*(.2+kind*.22));}`,
  }),
);
scene.add(cloud);
cloud.frustumCulled = false;
let cursor = 0;
dash.lights = true;
// Keep a local recovery point for a plunge off a bridge or through a streaming seam.
const road = new V(3.1, 0.65, 57.5),
  roadAngles = new T.Euler(0, 0, 0, "YXZ");
function rememberRoad(p, q) {
  road.copy(p);
  roadAngles.setFromQuaternion(q, "YXZ");
}
export function stageWest({ x = -294, y = 0, z = 0, yaw = Math.PI / 2 } = {}) {
  const pos = new V(x, y + 0.61, z),
    rot = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw);
  rememberRoad(pos, rot);
  body.setTranslation(pos);
  body.setRotation(rot);
  body.setLinvel(new V());
  body.setAngvel(new V());
  car.position.copy(pos);
  car.quaternion.copy(rot);
  proxy.setTranslation(pos, true);
  proxy.setRotation(rot, true);
  physics.reset();
  life.fill(0);
}
// Keep ramps and bridges intact. Search only a short distance above the chassis.
export function recoverCar() {
  const p = body.translation(),
    q = new T.Quaternion().copy(body.rotation());
  const yaw = new T.Euler().setFromQuaternion(q, "YXZ").y;
  const ray = new R.Ray(new V(p.x, p.y + 0.45, p.z), new V(0, -1, 0));
  const hit = world.castRay(ray, 4, false, R.QueryFilterFlags.ONLY_FIXED);
  const y = hit ? ray.origin.y - hit.timeOfImpact : Math.max(0, p.y - 0.61);
  stageWest({ x: p.x, y: y + 0.1, z: p.z, yaw });
  dash.speed = 0;
}
export function drive(active, dt) {
  if (body.translation().y < -3) {
    stageWest({
      x: road.x,
      y: Math.max(0, road.y - 0.49),
      z: road.z,
      yaw: roadAngles.y,
    });
  } else if (active && pressed.has("KeyT")) {
    rememberRoad(new V(3.1, 0.68, 57.5), new T.Quaternion());
    body.setTranslation(new V(3.1, 0.68, 57.5), true);
    body.setRotation(new T.Quaternion(), true);
    body.setLinvel(new V(), true);
    body.setAngvel(new V(), true);
    physics.reset();
    life.fill(0);
  }
  if (active && pressed.has("KeyO")) dash.manual = !dash.manual;
  if (active && dash.manual)
    dash.gear = clamp(
      dash.gear + pressed.has("KeyE") - pressed.has("KeyQ"),
      1,
      6,
    );
  if (active && pressed.has("KeyX")) dash.engineOff = !dash.engineOff;
  for (const lamp of blinkers)
    lamp.visible =
      active &&
      Math.sign(lamp.position.x) === dash.signal &&
      !!(Math.floor(performance.now() / 450) % 2);
  physics.step(
    active && !dash.engineOff ? +!!k.KeyW - !!k.KeyS : 0,
    active ? +!!k.KeyA - !!k.KeyD : 0,
    active && !!k.Space,
    active && (k.ShiftLeft || k.ShiftRight),
    !active,
    dt,
  );
  if (wheels.every((w) => w.grounded)) {
    const p = body.translation();
    if (p.y > 0 && road.distanceToSquared(p) > 16)
      rememberRoad(p, new T.Quaternion().copy(body.rotation()));
  }
  const lit = dash.lights,
    stop = Math.max(dash.hand, dash.brake);
  tailLight.intensity = (lit ? 0.08 : 0) + stop * 0.36;
  for (const bulb of brakeLamps) {
    bulb.visible = active && stop > 0.12;
    bulb.material.opacity = stop;
  }
  for (const jet of jets) {
    jet.visible = !!(active && dash.boost && dash.speed > 12);
    if (jet.visible) {
      jet.position.z = fleet[selection][2] / 2 + 0.13;
      jet.scale.y = 0.45 + 0.13 * Math.sin(performance.now() * 0.065);
    }
  }
  if (tail) {
    tail.emissive.set(0xff0010);
    tail.emissiveIntensity = (lit ? 0.36 : 0) + stop * 1.45;
  }
  for (const w of wheels) {
    if (w.hub) {
      w.hub.position.y = w.base + 0.71 - w.travel;
      w.hub.rotation.set(w.spin, w.z < 0 ? dash.steer : 0, 0, "YXZ");
    }
    if (w.grounded && w.z > 0 && dash.speed > 22) {
      const i = cursor++ % count;
      w.point.toArray(positions, 3 * i);
      life[i] = 1;
      smoke[i] = dash.hand > 0.3 || dash.slip > 0.22 ? 1 : 0;
    }
  }
  cloud.visible = false;
  for (let i = 0; i < count; i++)
    if (life[i] > 0) {
      cloud.visible = true;
      life[i] -= dt * (smoke[i] ? 1.6 : 2.85);
      positions[i * 3 + 1] += dt * (smoke[i] ? 1.46 : 0.83);
    }
  if (cloud.visible)
    for (const attr of Object.values(cloudGeo.attributes))
      attr.needsUpdate = true;
}
