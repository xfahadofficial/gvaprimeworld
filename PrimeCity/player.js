import { towerStep } from "./terrain/gallery.js";
import { flatLand } from "./terrain/footing.js";
let onLand = false;
import { driverHands } from "./rendering/hands.js";
export function cockpitHands() {
  return actor?.hands;
}
import { nearestRide, board, parkRide, driveRide, gate } from "./mobility.js";
import { emitter } from "./rendering/light.js";
import { names } from "./story.js";
import { setupView, viewWeapon, useSleeves } from "./firstPerson.js";
import { gestures } from "./motion.js";
export const readyView = setupView();
import { character, retire } from "./rig.js";
import { weapons, lots } from "./fleet.js";
import { release, shadow } from "./core.js";
import { exchange, selection } from "./drive.js";
import {
  T,
  R,
  V,
  world,
  scene,
  box,
  model,
  camera,
  keys as k,
  pressed,
  damp,
} from "./core.js";
import { assets as a } from "./config.js";
import { car, body as chassis } from "./drive.js";
import { report, nonBlocking } from "./response.js";
import { actors } from "./city.js";
import { setPartnerCollider } from "./physics/world.js";
export const hero = new T.Group(),
  state = {
    lead: 0,
    appearance: a.player,
    inside: false,
    aim: false,
    ammo: 30,
    reserve: 120,
    wanted: 0,
    cash: 2500,
    yaw: 0,
    pitch: 0.072,
    view: 0,
    distance: 0,
    stealth: false,
    cover: null,
    weapon: 0,
    unarmed: false,
    move: "",
    progress: 0,
    hand: 0,
    land: 0,
    kick: 0,
    speed: 0,
    reload: 0,
    punch: 0,
    hit: 0,
    shoulder: 1,
    health: 100,
    stamina: 100,
  };
scene.add(hero);
const body = world.createRigidBody(
  R.RigidBodyDesc.kinematicPositionBased().setTranslation(1.24, 0.92, 59.24),
);
const capsule = world.createCollider(R.ColliderDesc.capsule(0.55, 0.34), body);
const controller = world.createCharacterController(0.012);
controller.enableAutostep(0.28, 0.24, true);
controller.enableSnapToGround(0.16);
hero.position.set(1.24, 0, 59.24);

const heroShadow = shadow(hero, 1.3, 0.98);
const socket = new T.Group();
let gun,
  request = 0,
  actor;
const inventory = weapons.map((w) => ({ ammo: w[4], reserve: w[4] * 4 }));
export async function equip(index) {
  const ticket = ++request;
  const [name, file, length, yaw] = weapons[index];
  if (index === state.weapon && gun) {
    state.unarmed = false;
    return;
  }
  const m = await model(file, "z", length, yaw);
  if (ticket !== request) {
    release(m);
    return;
  }
  inventory[state.weapon] = { ammo: state.ammo, reserve: state.reserve };
  Object.assign(state, inventory[index]);
  state.weapon = index;
  reload = 0;
  recoil = 0;
  release(gun);
  gun = m;
  m.position.set(0, -0.07, -length * 0.21);
  socket.add(m);
  viewWeapon(m);
  state.unarmed = false;
}
export const gunReady = equip(0);
// Split clips into disjoint track sets so locomotion survives upper-body overrides.
let mixer;
const layers = [{}, {}],
  playing = [];
const profiles = [
  {},
  {
    position: new V(-11.25, 0.15, 55),
    yaw: 0,
    health: 100,
    stamina: 100,
    unarmed: true,
  },
];
const waiting = new T.Group();
// The inactive lead remains in the world, outside the civilian AI pool.
const waitingBody = world.createRigidBody(
  R.RigidBodyDesc.kinematicPositionBased(),
);
setPartnerCollider(
  world.createCollider(
    R.ColliderDesc.capsule(0.59, 0.28).setTranslation(0, 0.9, 0),
    waitingBody,
  ),
);
function placePartner(position) {
  waiting.position.copy(position);
  waitingBody.setTranslation(position, true);
  waitingBody.setNextKinematicTranslation(position);
}
scene.add(waiting);
shadow(waiting, 1.25, 0.92);
let cast;
export const heroReady = Promise.all([
  character(a.player),
  character(a.police, true),
]).then((models) => {
  cast = models;
  for (const model of models) model.hands = driverHands(model);
  const [m, second] = models;
  waiting.add(second);
  placePartner(profiles[1].position);
  second.traverse((n) => {
    if (n.isMesh) n.material.color.set(0xacc9ff);
  });
  hero.add(m);
  actor = m;
  if (m.grip) {
    m.grip.add(socket);
    return;
  }
  mixer = new T.AnimationMixer(m);
  const hand = m.getObjectByName(a.hand);
  if (hand) {
    hand.add(socket);
    socket.position.set(0, 0, 0);
    socket.rotation.set(0, 0, 0);
    socket.scale.setScalar(1 / hand.getWorldScale(new V()).x);
  } else {
    hero.add(socket);
    socket.position.set(0.32, 1.35, -0.56);
    socket.rotation.set(0, 0, 0);
  }
  for (const [name, label] of Object.entries(a.clips)) {
    const clip = m.animations.find((c) => c.name === label);
    if (!clip) continue;
    layers.forEach((layer, i) => {
      const tracks = clip.tracks.filter(
        (t) => Number(a.upper.test(t.name.split(".")[0])) === i,
      );
      if (!tracks.length) return;
      const action = mixer.clipAction(
        new T.AnimationClip(name + i, clip.duration, tracks),
      );
      if (["Jump", "Shoot", "Reload", "Enter", "Exit"].includes(name)) {
        action.setLoop(T.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      layer[name] = action;
    });
  }
});
function blend(i, name) {
  const next = layers[i][name] || layers[i].Idle;
  if (!next || next === playing[i]) return;
  playing[i]?.fadeOut(0.14);
  next.reset().fadeIn(0.14).play();
  playing[i] = next;
}
const s = state,
  velocity = new V(),
  ray = new T.Raycaster();
let vy = 0,
  phase = 0,
  recoil = 0,
  reload = 0,
  transition = 0,
  vault = 0;
const flash = new T.PointLight(0xffa73d, 0, 3);
scene.add(flash);
const spark = emitter(socket, 0xff9b36, 0.38, 0.39);
// Toggling the hand socket on holster, swim or enter used to trigger a
// second round of shader compilation throughout the scene.
export function syncMuzzle() {
  if (!hero.visible || !socket.visible || state.inside) {
    flash.intensity = 0;
    return;
  }
  if (flash.intensity > 0) spark.getWorldPosition(flash.position);
}
function shoot() {
  s.ammo--;
  recoil = weapons[s.weapon][5];
  s.kick = 0.14;
  camera.updateMatrixWorld();

  ray.setFromCamera(new T.Vector2(), camera);
  const hit = world.castRay(
    new R.Ray(ray.ray.origin, ray.ray.direction),
    140,
    true,
    undefined,
    undefined,
    capsule,
  );
  s.lastHit = hit?.collider.handle ?? null;
  const victim = actors.find((v) => v.body === hit?.collider.parent());
  report(actors, hero.position, victim);
  if (victim) {
    s.hit = 0.18;
    if (victim.type === "traffic") return;
    victim.health =
      (victim.health ?? 100) - (s.weapon === 2 || s.weapon === 5 ? 100 : 40);
    if (victim.health > 0) {
      victim.timer = victim.duration = 0.85;
      victim.reaction = "Flinch";
      return;
    }
    scene.remove(victim.m);
    world.removeRigidBody(victim.body);
    actors.splice(actors.indexOf(victim), 1);
  }
}

let duration = 0,
  elapsed = 0,
  cooldown = 0,
  impact = false;
const rollDir = new V(),
  upAxis = new V(0, 1, 0);
function begin(name, length) {
  if (gestures.includes(name)) s.returnAngle = hero.rotation.y;
  s.move = name;
  duration = length;
  elapsed = 0;
  s.progress = 0;
  impact = false;
}
export function gesture(i) {
  if (
    s.inside ||
    transition ||
    vy ||
    reload ||
    s.move === "Roll" ||
    !gestures[i]
  )
    return;
  s.cover = null;
  s.stealth = false;
  if (s.move === gestures[i]) s.move = "";
  else begin(gestures[i], i === 5 ? 4.2 : 2.35);
  if (i === 0) {
    for (const npc of actors) {
      if (
        npc.type === "npc" &&
        npc.m.position.distanceToSquared(hero.position) < 14 ** 2
      ) {
        npc.reaction = "Wave";
        npc.timer = npc.duration = 2.4;
        break;
      }
    }
  }
}
function strike() {
  const dir = new V(0, 0, -1).applyAxisAngle(upAxis, s.yaw);
  const start = hero.position.clone().add(new V(0, 1.14, 0));
  const hit = world.castShape(
    start,
    new T.Quaternion(),
    dir,
    new R.Ball(0.24),
    0,
    1.34,
    true,
    undefined,
    undefined,
    capsule,
  );
  const other = actors.find((n) => n.body === hit?.collider.parent());
  if (!other || other.type === "traffic") return;
  other.reaction = "Flinch";
  other.timer = 0.94;
  s.hit = 0.15;
  other.duration = other.timer;
  report(actors, hero.position, other, true);
}
function actions(dt) {
  s.hit = Math.max(0, s.hit - dt);
  s.kick = s.kick < 0.001 ? 0 : s.kick * Math.exp(-dt * 27);
  s.land = Math.max(0, s.land - dt * 4.8);
  cooldown = Math.max(0, cooldown - dt);
  const moving = k.KeyW || k.KeyS || k.KeyA || k.KeyD;
  if (
    gestures.includes(s.move) &&
    (moving ||
      k.fire ||
      k.aim ||
      pressed.has("Space") ||
      pressed.has("Enter") ||
      pressed.has("KeyR") ||
      pressed.has("Escape"))
  )
    s.move = "";
  if (pressed.has("KeyJ")) gesture(0);
  if (pressed.has("KeyX")) gesture(2);
  if (pressed.has("Digit0") && !reload) s.unarmed = !s.unarmed;
  if (pressed.has("KeyU")) s.shoulder *= -1;
  if (!s.move && !transition && !reload && !vy) {
    if (pressed.has("Space") && k.aim && s.stamina >= 18) {
      rollDir.set(+!!k.KeyD - !!k.KeyA, 0, +!!k.KeyS - !!k.KeyW);
      if (!rollDir.lengthSq()) rollDir.z = -1;
      rollDir.normalize().applyAxisAngle(upAxis, s.yaw);
      begin("Roll", 0.72);
      s.stamina -= 18;
      s.cover = null;
      s.stealth = false;
    } else if (
      !cooldown &&
      (pressed.has("KeyE") || (s.unarmed && (k.fire || pressed.has("Fire"))))
    ) {
      s.hand = 1 - s.hand;
      begin("Punch", 0.47);
      cooldown = 0.5;
    }
  }
  if (s.move) {
    elapsed += dt;
    s.progress = Math.min(1, elapsed / duration);
    if (s.move === "Punch" && !impact && s.progress >= 0.36) {
      impact = true;
      strike();
    }
    if (s.progress >= 1) {
      if (gestures.includes(s.move)) s.returning = 0.32;
      s.move = "";
      s.progress = 0;
    }
  }
  s.punch = s.move === "Punch" ? s.progress : 0;
}

export async function wear(entry) {
  if (s.inside || s.transitioning || s.move)
    throw Error("Stand on foot to change models");
  let target;
  try {
    if (entry.error) throw Error(entry.error);
    target = await character(
      entry.file,
      entry.file === a.police,
      false,
      entry.forward,
    );
    if (!target.grip || !target.getObjectByProperty("isMesh", true))
      throw Error("Missing rig");
  } catch {
    target = await character(s.lead ? a.police : a.player, !!s.lead);
    target.userData.fit = "fallback model";
  }
  target.hands = driverHands(target);
  const previous = actor;
  previous.hands?.dispose();
  cast[s.lead] = actor = target;
  s.appearance = actor.userData.source;
  hero.add(actor);
  actor.grip.add(socket);
  retire(previous, cast);
  actor.pose?.(0.05, 0);
  return target.userData.fit;
}
const feetHeight = [0, 0],
  probeDir = new V(0, -1, 0);
let probeDelay = 0,
  idleDelta = 0;
export function switchLead(dt, notify) {
  const other = 1 - s.lead;
  idleDelta += dt;
  waiting.visible =
    waiting.position.distanceToSquared(
      s.ride?.root.position || (s.inside ? car.position : hero.position),
    ) <
    40 ** 2;
  if (waiting.visible && idleDelta > 0.066) {
    cast[other].pose?.(Math.min(idleDelta, 0.1), 0);
    idleDelta = 0;
  }
  if (!pressed.has("KeyK")) return;
  if (
    s.inside ||
    transition ||
    s.move ||
    reload ||
    vy ||
    s.aim ||
    !cast.every((m) => m.grip)
  ) {
    notify(
      s.inside ? "Stop and exit to switch" : "Finish your action to switch",
    );
    return;
  }
  const next = profiles[other];
  Object.assign(profiles[s.lead], {
    position: hero.position.clone(),
    yaw: s.yaw,
    health: s.health,
    stamina: s.stamina,
    unarmed: s.unarmed,
  });
  placePartner(hero.position);
  waiting.rotation.y = hero.rotation.y;
  waiting.add(actor);
  actor = cast[other];
  hero.add(actor);
  actor.grip.add(socket);
  useSleeves(other);
  Object.assign(s, {
    lead: other,
    appearance: actor.userData.source,
    health: next.health,
    stamina: next.stamina,
    unarmed: next.unarmed,
    yaw: next.yaw,
    pitch: 0.072,
    stealth: false,
    exhausted: next.stamina <= 0,
    cover: null,
    returning: 0,
    kick: 0,
    land: 0,
    talk: false,
  });
  s.zoom = 0.62;
  hero.rotation.y = s.yaw;
  hero.position.copy(next.position);
  velocity.setScalar(0);
  recoil = 0;
  body.setTranslation(next.position.clone().add(new V(0, 0.9, 0)), true);
  body.setNextKinematicTranslation(body.translation());
  notify(names[s.lead] + (other ? "  ·  Investigator" : "  ·  Courier"));
  document.getElementById("swap").animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 390,
    easing: "ease-out",
  });
}
export function partnerMap(ctx) {
  ctx.fillStyle = "#d199ff";
  ctx.beginPath();
  ctx.arc(waiting.position.x, waiting.position.z, 4.5, 0, Math.PI * 2);
  ctx.fill();
}
// Seat the selected rig for rendering without moving the on-foot collider.
const priorPosition = new V(), seatedRotation = new T.Quaternion(),
  seatOffset = new V(),
  priorScale = new V();
let priorVisibility = false;
export function showDriver(root, seat, turn, dt, bike = false) {
  priorVisibility = hero.visible;
  priorPosition.copy(hero.position);
  seatedRotation.copy(hero.quaternion);
  priorScale.copy(hero.scale);
  hero.visible = true;
  heroShadow.visible = false;
  socket.visible = false;
  hero.position
    .copy(root.position)
    .add(
      seatOffset
        .set(seat[0], seat[1], seat[2])
        .applyQuaternion(root.quaternion),
    );
  hero.quaternion.copy(root.quaternion);
  hero.scale.setScalar(seat[3]);
  actor.pose?.(dt, 0, false, 0, 0, false, false, false, 0, {
    driving: !bike,
    bike,
    turn,
  });
}
export function hideDriver() {
  hero.position.copy(priorPosition);
  hero.visible = priorVisibility;
  heroShadow.visible = true;
  hero.quaternion.copy(seatedRotation);
  hero.scale.copy(priorScale);
}
export function visitRide(r) {
  if (s.inside || s.transitioning || s.move || s.wanted)
    throw Error("Exit, finish your action and clear the patrol first");
  const p = gate(r).clone();
  if (!r.gate)
    p.add(
      new V(r.kind === "tank" ? 2.5 : 1.25, 0, 0).applyAxisAngle(upAxis, r.yaw),
    );
  else p.x -= 0.6;
  hero.position.copy(p);
  hero.rotation.y = s.yaw = r.yaw ?? 0;
  onLand = false;
  probeDelay = vault = 0;
  feetHeight.fill(0);
  k.aim = k.fire = false;
  Object.assign(s, {
    cover: null,
    stealth: false,
    swimming: false,
    aim: false,
    returning: false,
    land: 0,
  });
  s.pitch = 0.09;
  if (r.space) {
    s.yaw = hero.rotation.y = Math.atan2(
      p.x - r.root.position.x,
      p.z - r.root.position.z,
    );
    s.pitch = -0.42;
  }
  velocity.setScalar(0);
  s.speed = 0;
  vy = 0;
  body.setTranslation(p.clone().add(new V(0, 0.92, 0)), true);
  body.setNextKinematicTranslation(body.translation());
}
export function respawn() {
  parkRide(s);
  vy = transition = vault = recoil = reload = cooldown = 0;
  velocity.setScalar(0);
  Object.assign(s, {
    health: 100,
    stamina: 100,
    wanted: 0,
    inside: false,
    aim: false,
    move: "",
    unarmed: true,
    stealth: false,
    cover: null,
    transitioning: false,
    yaw: 0,
    pitch: 0.072,
    loading: false,
    progress: 0,
  });
  hero.visible = true;
  hero.position.set(10.95, 0.15, 59);
  body.setTranslation(new V(10.95, 1.05, 59), true);
  body.setNextKinematicTranslation(body.translation());
  capsule.setEnabled(true);
  k.fire = k.aim = false;
}
function syncGallery() {
  velocity.setScalar(0);
  vy = vault = s.speed = 0;
  s.aim = false;
  s.cover = null;
  s.near = false;
  hero.rotation.y = s.yaw;
  const center = hero.position.clone();
  center.y += 0.9;
  body.setTranslation(center, true);
  body.setNextKinematicTranslation(center);
}
export function walk(dt, notify) {
  if (towerStep(dt, s, hero, syncGallery)) return;
  if (s.inside || hero.position.y > -0.45) s.swimming = false;
  if (s.ride) {
    const exit = driveRide(dt, s, notify);
    if (exit) {
      parkRide(s);
      s.inside = false;
      hero.visible = true;
      s.nearRide = null;
      s.pitch = 0.08;
      hero.position.copy(exit);
      hero.rotation.set(0, s.yaw, 0);
      body.setTranslation(exit.clone().add(new V(0, 0.915, 0)), true);
      body.setNextKinematicTranslation(body.translation());
      capsule.setEnabled(true);
      velocity.setScalar(0);
      vy = 0;
    } else if (s.ride.kind === "bike") {
      hero.position.copy(s.ride.root.position);
      hero.rotation.copy(s.ride.root.rotation);
      hero.visible = s.ride.view !== 2;
      actor.pose?.(dt, 0, false, 0, 0, false, false, false, 0, { bike: true });
    }
    return;
  }
  s.nearRide = null;
  if (!s.inside) actions(dt);

  let nearest = null,
    best = hero.position.distanceTo(car.position);
  if (!s.inside && !transition) {
    for (const lot of lots) {
      const dist = hero.position.distanceTo(lot.m.position);
      if (dist < best && dist < 3.25) {
        nearest = lot;
        best = dist;
      }
    }
    s.nearRide = nearestRide(hero.position, actors, best);
    if (s.nearRide && !s.move && !reload && pressed.has("Enter")) {
      board(s, s.nearRide, actors);
      capsule.setEnabled(false);
      hero.visible = false;
      socket.visible = false;
      flash.intensity = 0;
      velocity.setScalar(0);
      vy = 0;
      return;
    }
    if (nearest && !s.move && pressed.has("Enter")) exchange(nearest);
  }
  s.returning = Math.max(0, (s.returning || 0) - dt);
  s.nearCar = nearest?.id ?? selection;
  const door = new V(-1.7, 0, 0)
    .applyQuaternion(car.quaternion)
    .add(car.position);
  door.y = Math.max(0, car.position.y - 0.56);
  s.near = !!nearest || hero.position.distanceTo(door) < 3;
  if (
    pressed.has("Enter") &&
    !transition &&
    !s.move &&
    (s.inside || s.near) &&
    new V().copy(chassis.linvel()).length() < 3
  ) {
    transition = 0.62;
    s.cover = null;
    s.stealth = false;
    s.aim = false;
    s.action = s.inside ? "Exit" : "Enter";
    if (s.inside) {
      hero.visible = true;
      hero.position.copy(door);
      s.inside = false;
    }
    capsule.setEnabled(false);
  }
  s.transitioning = !!transition;
  if (transition) {
    transition = Math.max(0, transition - dt);
    hero.position.lerp(door, dt * 8);
    if (!transition) {
      s.inside = s.action === "Enter";
      hero.visible = !s.inside;
      capsule.setEnabled(!s.inside);
      body.setTranslation(hero.position.clone().add(new V(0, 0.91, 0)), true);
      velocity.setScalar(0);
    }
  }
  if (s.inside) {
    flash.intensity = 0;
    if (pressed.has("KeyV")) s.view = (s.view + 1) % 4;
    return;
  }
  if (pressed.has("KeyV")) s.distance = (s.distance + 1) % 4;
  if (pressed.has("KeyZ")) s.distance = s.distance === 3 ? 0 : 3;
  if (pressed.has("ControlLeft") || pressed.has("ControlRight"))
    s.stealth = !s.stealth;
  s.aim = !s.swimming && !!k.aim && !k.KeyC && !s.move;
  // Detect a nearby wall at waist height. Retain its normal for strafing.
  if (pressed.has("KeyQ")) {
    if (s.cover) s.cover = null;
    else {
      let best = 1.42;
      const ray = new R.Ray(
        hero.position.clone().add(new V(0, 0.75, 0)),
        new V(),
      );
      for (let i = 0; i < 12; i++) {
        ray.dir.set(
          Math.sin((i * Math.PI) / 6),
          0,
          Math.cos((i * Math.PI) / 6),
        );
        const hit = world.castRayAndGetNormal(
          ray,
          best,
          true,
          undefined,
          undefined,
          capsule,
        );
        if (hit && Math.abs(hit.normal.y) < 0.25) {
          s.cover = new V().copy(hit.normal);
          best = hit.timeOfImpact;
        }
      }
    }
  }
  if (k.ShiftLeft || k.ShiftRight || pressed.has("Space")) {
    s.cover = null;
    s.stealth = false;
  }

  for (let i = 0; i < weapons.length; i++)
    if (
      pressed.has("Digit" + (i + 1)) &&
      !reload &&
      (i !== s.weapon || s.unarmed)
    )
      equip(i).catch(console.warn);
  const capacity = weapons[s.weapon][4];
  recoil = Math.max(0, recoil - dt);
  flash.intensity = recoil > weapons[s.weapon][5] - 0.055 ? 5 : 0;
  if (reload > 0) {
    reload = Math.max(0, reload - dt);
    if (!reload) {
      const count = Math.min(capacity - s.ammo, s.reserve);
      s.ammo += count;
      s.reserve -= count;
    }
  } else if (
    !s.unarmed &&
    !s.move &&
    (pressed.has("KeyR") || (!s.ammo && k.fire)) &&
    s.reserve &&
    s.ammo < capacity
  )
    reload = 1.45;
  else if (
    !s.move &&
    !s.unarmed &&
    !s.swimming &&
    (k.fire || pressed.has("Fire")) &&
    !k.KeyC &&
    s.ammo &&
    !recoil &&
    !transition
  )
    shoot();
  spark.position.z = -weapons[s.weapon][2] * 0.72;
  spark.visible = flash.intensity > 0;
  s.loading = !!reload;
  s.reload = reload;
  socket.visible = !s.swimming && !s.unarmed && !s.move && !transition;
  const direction = new V(+!!k.KeyD - !!k.KeyA, 0, +!!k.KeyS - !!k.KeyW)
    .normalize()
    .applyAxisAngle(new V(0, 1, 0), s.yaw);
  if (s.cover) {
    const probe = new R.Ray(
      hero.position.clone().add(new V(0, 0.75, 0)),
      s.cover.clone().negate(),
    );
    const hit = world.castRay(probe, 1.55, true, undefined, undefined, capsule);
    if (!hit || direction.dot(s.cover) > 0.8) s.cover = null;
    else
      direction
        .projectOnPlane(s.cover)
        .addScaledVector(s.cover, -Math.min(1, (hit.timeOfImpact - 0.47) * 3));
  }
  const sprinting =
    (k.ShiftLeft || k.ShiftRight) &&
    !s.aim &&
    !s.move &&
    direction.lengthSq() &&
    s.stamina > 0 &&
    !s.exhausted;
  if (s.stamina <= 0) s.exhausted = true;
  if (s.stamina > 23) s.exhausted = false;

  const speed = s.move
    ? 0
    : s.cover
      ? 1.7
      : s.aim
        ? 2.35
        : s.stealth
          ? 1.54
          : sprinting
            ? 4.65
            : 1.86;
  velocity.lerp(
    direction.multiplyScalar(s.swimming ? (sprinting ? 3.4 : 2.15) : speed),
    1 - Math.exp(-(direction.lengthSq() ? 16 : 22) * dt),
  );
  if (
    !s.move &&
    !k.aim &&
    pressed.has("Space") &&
    (onLand || controller.computedGrounded())
  ) {
    const dir = velocity.clone().normalize();
    const wall =
      dir.length() &&
      world.castRay(
        new R.Ray(hero.position.clone().add(new V(0, 0.45, 0)), dir),
        1.2,
        true,
        undefined,
        undefined,
        capsule,
      );
    if (
      wall &&
      !world.castRay(
        new R.Ray(hero.position.clone().add(new V(0, 1.24, 0)), dir),
        1.2,
        true,
        undefined,
        undefined,
        capsule,
      )
    )
      vault = 0.45;
    vy = vault ? 6.5 : 5.6;
  }
  // Body centre is 90 cm above the feet. The bay is at y = -1.
  // Keep the head and first-person camera clear without adding a solid
  // ocean floor that would block vessels. Space gives a ledge climb.
  if (s.swimming && pressed.has("Space")) {
    vy = 9.6;
    s.swimming = false;
    vault = 0;
  }
  vy -= 16 * dt;
  let moving = 0;
  if (!transition) {
    const delta = velocity.clone().multiplyScalar(dt);
    if (s.move === "Roll")
      delta
        .copy(rollDir)
        .multiplyScalar(7.8 * Math.sin(Math.PI * s.progress) * dt);
    if (vault) {
      delta.normalize().multiplyScalar(5 * dt);
      vault = Math.max(0, vault - dt);
    }
    delta.y = vy * dt;
    controller.computeColliderMovement(
      capsule,
      delta,
      0,
      undefined,
      (c) => !flatLand.has(c.handle) && !nonBlocking(c),
    );
    // Drive stride, bob and endurance from actual horizontal travel.
    // Ignore sub-step contact jitter while pushing against a wall.
    const travel = controller.computedMovement();
    const distance = Math.hypot(travel.x, travel.z);
    if (distance > 0.2 * dt)
      moving = Math.min(velocity.length(), distance / dt);
    const pos = new V().copy(body.translation()).add(travel);
    // At distant cities sweeping over coplanar triangle seams can snag
    // the capsule. Probe the actual land footprint under the new position.
    onLand =
      vy <= 0 &&
      body.translation().y >= 0.55 &&
      pos.y <= 0.902 &&
      !!world.castRay(
        new R.Ray(new V(pos.x, 0.4, pos.z), probeDir),
        0.5,
        true,
        undefined,
        undefined,
        capsule,
        undefined,
        (c) => flatLand.has(c.handle),
      );
    if (onLand) pos.y = 0.902;
    if (pos.y < -1.24 && vy <= 0) {
      if (!s.swimming)
        notify("Swimming  ·  WASD to swim  ·  Space to climb out");
      s.swimming = true;
      s.cover = null;
      s.stealth = false;
      pos.y = -1.24;
      vy = 0;
    }
    body.setNextKinematicTranslation(pos);
    hero.position.copy(pos);
    hero.position.y -= 0.9;
    if ((onLand || controller.computedGrounded()) && vy < 0) {
      if (vy < -3) s.land = Math.min(1, -vy / 6);
      vy = 0;
    }
  }
  const running = sprinting && moving > (s.swimming ? 2.15 : 2.6);
  s.stamina = T.MathUtils.clamp(s.stamina + dt * (running ? -8 : 12), 0, 100);
  const angle = gestures.includes(s.move)
    ? s.yaw + Math.PI
    : s.move === "Roll"
      ? Math.atan2(-rollDir.x, -rollDir.z)
      : s.aim || s.distance === 3 || k.fire || s.punch
        ? s.yaw
        : moving > 0.2
          ? Math.atan2(-velocity.x, -velocity.z)
          : s.returning
            ? s.returnAngle
            : hero.rotation.y;
  hero.rotation.y +=
    Math.atan2(
      Math.sin(angle - hero.rotation.y),
      Math.cos(angle - hero.rotation.y),
    ) * (s.distance === 3 && !s.move ? 1 : s.move === "Roll" ? 0.55 : 0.27);
  // Sample the static surface under each foot at 20 Hz. The movement
  // capsule remains authoritative. Pose correction never changes physics.
  probeDelay -= dt;
  if (probeDelay <= 0) {
    probeDelay = 0.05;
    for (let i = 0; i < 2; i++) {
      const origin = new V(i ? 0.115 : -0.115, 0.38, 0)
        .applyQuaternion(hero.quaternion)
        .add(hero.position);
      const floor = world.castRay(
        new R.Ray(origin, probeDir),
        0.71,
        true,
        R.QueryFilterFlags.ONLY_FIXED,
      );
      feetHeight[i] = floor
        ? T.MathUtils.clamp(0.38 - floor.timeOfImpact, -0.18, 0.18)
        : 0;
    }
  }
  s.accel = damp(
    s.accel || 0,
    T.MathUtils.clamp((moving - s.speed) / dt / 18, -1, 1),
    10,
    dt,
  );
  s.turn = damp(
    s.turn || 0,
    Math.sin(angle - hero.rotation.y) * Math.min(1, moving / 4),
    10,
    dt,
  );
  s.speed = moving;
  s.airborne = !!vy;
  const base = transition
    ? s.action
    : vy
      ? "Jump"
      : moving < 0.2
        ? "Idle"
        : moving < 2.6
          ? "Walk"
          : moving < 5
            ? "Run"
            : "Sprint";
  blend(0, base);
  blend(
    1,
    transition
      ? base
      : reload
        ? "Reload"
        : recoil
          ? "Shoot"
          : s.aim
            ? "Aim"
            : base,
  );
  mixer?.update(dt);

  if (actor?.pose)
    actor.pose(
      dt,
      moving,
      !s.unarmed && (s.aim || !!k.fire),
      s.kick,
      reload,
      !!vy,
      !!transition,
      s.stealth || !!s.cover,
      s.aim ? s.pitch : 0,
      {
        ...s,
        feetHeight,
        guard: s.unarmed && s.aim,
        door: transition / 0.62,
        strafe: s.aim ? +!!k.KeyD - !!k.KeyA : 0,
        backward: s.aim && k.KeyS,
      },
    );
}
