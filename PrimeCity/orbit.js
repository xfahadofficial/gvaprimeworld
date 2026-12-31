import {
  advanceOrbit,
  missionKeys,
  resetEntry,
  orient,
  beginApproach,
  glide,
  glideHelp,
} from "./reentry.js";
import { hubs } from "./terrain/hubs.js";
// The launch track is compressed so the pad, station and rocket can live in
// one Jolt world. The trajectory uses km, seconds and geocentric radius.
import { T, V, camera, keys, pressed, clamp } from "./core.js";
export const deck = 640;
const consoles = [];
const pad = 0.055,
  center = 21;
const gravity = 9.81;
const zero = new V();
const axis = new T.Quaternion();
const earthRadius = 6371,
  earthMu = 398600.44;
const kmPerUnit = 400 / (deck - pad),
  clockRate = 6;
const launchSpeed = 11.2; // km/s, slightly above sea-level escape speed

function instruments(r, y, speed) {
  r.alt = Math.max(0, y - pad);
  r.altKm = r.alt * kmPerUnit;
  r.escapeKmps = Math.sqrt((2 * earthMu) / (earthRadius + r.altKm));
  r.v = r.climb = speed;
  r.kmps = (Math.abs(speed) * kmPerUnit) / clockRate;
  r.escapeRatio = clamp(
    (Math.max(0, speed) * kmPerUnit) / (clockRate * r.escapeKmps),
    0,
    1,
  );
  // Local speed drives motion blur and wind audio. HUD uses kmps instead.
  r.speed = Math.abs(speed) * 3.6;
  r.reverse = speed < 0;
  r.rpm = r.motor.visible ? 1200 + Math.min(6900, Math.abs(speed) * 57) : 0;
}

export function rocketDynamics(sim, r) {
  const p = r.root.position,
    origin = new V(),
    velocity = new V();
  const craft = sim.vehicle(
    new V(2.85, 20.95, 2.85),
    origin.copy(p).setY(p.y + center),
    axis,
    { mass: 78000, upright: true, damping: 2, friction: 0.18 },
  );
  if (!r.padGate) r.padGate = r.gate.clone();
  let orbitClock = 0;
  let target = p.y > deck / 2 ? deck : pad;
  let excessEnergy = 0,
    t = 0;
  function lock(y) {
    resetEntry(r);
    p.copy(r.home).setY(y);
    craft.setTranslation(origin.copy(p).setY(y + center));
    craft.setLinvel(zero);
    craft.setAngvel(zero);
    craft.setRotation(axis);
    r.body.setTranslation(p, true);
    r.gate.y = y + 0.025;
    r.motor.visible = false;
    r.flight = y === deck ? "Docked" : "Ready";
    excessEnergy = 0;
    r.stage?.(0, true);
    instruments(r, y, 0);
  }
  function reset(position) {
    if (!position) target = pad;
    if (!position || r.flight === "Ready" || r.flight === "Docked")
      lock(target);
    else {
      craft.setTranslation(origin.copy(p).setY(p.y + center));
      craft.setLinvel(zero);
      craft.setAngvel(zero);
      craft.setRotation(axis);
      excessEnergy = 0;
      instruments(r, p.y, 0);
    }
  }
  function input(dt, up, down, boost, dock = false) {
    if (r.glide) {
      glide(r, dt);
      return;
    }
    if (pressed.has("KeyO") && r.flight !== "Docked") {
      r.capture = true;
      target = deck;
    } else if (dock || up || down) {
      r.capture = false;
      target = dock ? deck : down ? pad : Infinity;
    }
    const returning = target === pad && r.flight !== "Ready";
    orient(r, dt, returning);
    if (r.capture && r.flight === "Orbit") {
      const now = performance.now();
      advanceOrbit(r, Math.min(0.5, (now - orbitClock) / 1000));
      orbitClock = now;
      r.stage?.(dt, false);
      return;
    }
    if (
      returning &&
      r.space &&
      hubs[r.airport] &&
      r.altKm < 34 &&
      r.v < 0 &&
      r.tankFree
    ) {
      beginApproach(r);
      glide(r, dt);
      return;
    }
    if (target === p.y && (r.flight === "Ready" || r.flight === "Docked"))
      return;
    const v = craft.linvel().y;
    let next, thrust;
    if (target === Infinity) {
      // Once the burn reaches 11.2 km/s, coast outwards. Conservation of
      // specific energy keeps speed above local escape at every altitude.
      const max = (launchSpeed * clockRate) / kmPerUnit;
      if (!excessEnergy && v >= max - 0.015)
        excessEnergy = launchSpeed ** 2 - r.escapeKmps ** 2;
      if (excessEnergy) {
        next =
          (Math.sqrt(excessEnergy + r.escapeKmps ** 2) * clockRate) / kmPerUnit;
        r.flight = "Escape";
        thrust = 0;
      } else {
        next = Math.min(max, v + (v < 0 ? 42 : boost ? 13.8 : 9.6) * dt);
        r.flight = "Ascent";
        thrust = boost ? 1.8 : 1.25;
      }
    } else {
      excessEnergy = 0;
      const d = target - p.y;
      const limit = returning
        ? 19 + 109 * T.MathUtils.smoothstep(r.altKm, 115, 270)
        : boost
          ? 185
          : 128;
      const desired =
        Math.sign(d) *
        Math.min(limit, Math.sqrt(2 * 27 * Math.abs(d)), Math.abs(d) * 4);
      const accel = clamp((desired - v) / dt, -42, 42);
      next = v + accel * dt;
      r.flight =
        target === deck
          ? Math.abs(d) < 120
            ? "Docking"
            : "Rendezvous"
          : Math.abs(d) < 68
            ? "Landing"
            : "Return";
      if (r.capture) r.flight = "Insertion";
      if (returning && r.heat > 0.01) r.flight = "Re-entry";
      thrust =
        returning && r.altKm > 8
          ? 0
          : accel > 0
            ? 1.32
            : accel < 0
              ? 0.22
              : 0.7;
    }
    // Cancel the engine's local 1g and linear damping. Jolt integrates the
    // commanded vertical speed, resolving collisions against the launch pad.
    velocity.set(0, next / (1 - 0.005 * dt) + gravity * dt, 0);
    craft.setLinvel(velocity);
    craft.setAngvel(zero);
    craft.setRotation(axis);
    r.stage?.(dt, false);
    t += dt;
    r.motor.visible = thrust > 0;
    r.motor.scale.y = thrust * (1 + 0.09 * Math.sin(72 * t));
  }
  function sync() {
    if (r.glide || r.flight === "Orbit") {
      craft.setTranslation(origin.copy(p).setY(p.y + center));
      craft.setLinvel(zero);
      r.body.setNextKinematicTranslation(p);
      return;
    }
    if (r.flight === "Ready" || r.flight === "Docked") {
      lock(target);
      return;
    }
    const y = craft.translation().y - center;
    if (
      Number.isFinite(target) &&
      (Math.abs(target - y) < 0.025 || (target - p.y) * (target - y) < 0)
    ) {
      if (r.capture) {
        p.set(r.home.x, deck, r.home.z);
        craft.setLinvel(zero);
        instruments(r, deck, 0);
        r.flight = "Orbit";
        r.stage?.(0, false);
        orbitClock = performance.now();
        advanceOrbit(r, 0);
        r.motor.visible = false;
      } else lock(target);
      return;
    }
    p.set(r.home.x, y, r.home.z);
    if (
      target === pad &&
      r.space &&
      hubs[r.airport] &&
      r.tankFree &&
      r.altKm < 160
    ) {
      const [, x, z] = hubs[r.airport];
      const blend = 1 - T.MathUtils.smoothstep(r.altKm, 95, 160);
      p.x += (x + 435 - p.x) * blend;
      p.z += (z + 1490 - p.z) * blend;
    }
    r.body.setNextKinematicTranslation(p);
    instruments(r, y, craft.linvel().y);
  }
  if (!r.glide) lock(target);
  return { craft, reset, input, sync };
}
export function guideRocket(r, dt, notify) {
  missionKeys(r, notify);
  if (pressed.has("KeyV")) r.view = (r.view + 1) % (r.space ? 5 : 3);
  if (pressed.has("KeyT")) r.dynamics.reset();
  const dock = !r.space && pressed.has("Space");
  r.dynamics.input(
    dt,
    pressed.has("KeyW") || pressed.has("ArrowUp"),
    pressed.has("KeyS") || pressed.has("ArrowDown"),
    keys.ShiftLeft || keys.ShiftRight,
    dock,
  );
  if (dock) notify("Station rendezvous · 400 km");
  if (pressed.has("Enter")) {
    if (["Ready", "Docked", "Landed"].includes(r.flight)) return r.gate.clone();
    notify(
      r.space
        ? "S · Return to launch pad"
        : "Space · Dock at station   /   S · Return to launch pad",
    );
  }
}
export function rocketHelp(r) {
  if (r.glide) return glideHelp(r);
  const landing = r.space ? " · J " + (hubs[r.airport]?.[0] || "Pad") : "";
  if (r.flight === "Orbit")
    return (
      "Orbit " +
      (r.warp || 1) +
      "× · U time · " +
      Math.floor(r.orbitTime / 60) +
      " min · S return" +
      landing
    );
  if (r.heat > 0.01)
    return (
      "Re-entry · " +
      Math.round(100 * r.heat) +
      "% heating · " +
      Math.round(r.altKm) +
      " km" +
      landing
    );
  const controls = r.space
    ? " · W launch · O orbit · S return · V view" + landing
    : " · W escape · O orbit · Space dock · S return · V view";
  if (r.flight === "Docked")
    return "Docked · Enter walk station · W escape · S return";
  if (r.flight === "Ready") return "Enter exit" + controls;
  return (
    r.flight +
    " · " +
    r.kmps.toFixed(2) +
    " km/s · escape " +
    r.escapeKmps.toFixed(2) +
    " km/s" +
    controls
  );
}
export function rocketCamera(r, p, input, pivot) {
  if (r.glide) {
    if (r.view === 2) {
      camera.position.copy(p);
      camera.position.y += 6;
      camera.rotation.set(
        -0.17 + input.elevation,
        r.yaw + input.orbit,
        r.bank * 0.45,
        "YXZ",
      );
    } else {
      pivot.y += 4;
      camera.position
        .set(0, 14, r.view === 3 ? 95 : 61)
        .applyAxisAngle(new V(0, 1, 0), r.yaw + input.orbit)
        .add(pivot);
      camera.lookAt(pivot);
    }
    return;
  }
  const angle = input.orbit + 0.4 * r.side;
  // The second Discovery view rides on the starboard side above the wing.
  if (r.space && r.view === 2) {
    const horizon = Math.acos(earthRadius / (earthRadius + r.altKm));
    camera.position.copy(p);
    camera.position.y += 34;
    camera.rotation.set(
      -Math.min(1.39, horizon + 0.08) + input.elevation,
      Math.PI + input.orbit,
      0,
      "YXZ",
    );
    return;
  }
  const view = r.space && r.view > 2 ? r.view - 2 : r.view;
  const radius = (r.space ? [76, 105, 68] : [61, 90, 46])[view];
  const y = view === 2 ? 55 : 8;
  const ascent = T.MathUtils.smoothstep(r.altKm, 18, 180);
  const dip = Math.acos(earthRadius / (earthRadius + r.altKm));
  if (r.space && r.view === 1) {
    camera.position.copy(p).add(new V(3.15, 29, 7.4));
    camera.rotation.set(
      -Math.min(1.36, dip + 0.31) + input.elevation,
      -0.61 + input.orbit,
      0,
      "YXZ",
    );
    return;
  }
  const tilt = ascent * Math.min(1.39, dip + [0.16, 0.06, 0.54][view]);
  pivot.y += r.space ? 10 + 9 * T.MathUtils.smoothstep(r.altKm, 260, 400) : 19;
  camera.position
    .set(0, y * (1 - ascent) + radius * Math.sin(tilt), radius * Math.cos(tilt))
    .applyEuler(new T.Euler(-input.elevation, angle, 0, "YXZ"))
    .add(pivot);
  camera.lookAt(pivot);
}

export function stationServices(s, p, notify) {
  if (s.inside || p.y < deck - 0.5 || p.y > deck + 3) return;
  for (const c of consoles) {
    const close = Math.hypot(c.x - p.x, c.z - p.z) < 4;
    if (close && !c.active)
      notify("Enter · Medical station · Restore health and stamina");
    c.active = close;
    if (close && pressed.has("Enter")) {
      s.health = s.stamina = 100;
      s.exhausted = false;
      notify("Medical scan complete · Health and stamina restored");
    }
  }
}

// Shared geometry and materials keep the launch fleet lightweight.
const shell = new T.CylinderGeometry(1, 1, 1, 24);
const nose = new T.CylinderGeometry(0.04, 1, 1, 24);
const plume = new T.ConeGeometry(1, 1, 20).rotateX(Math.PI);
const palette = new Map();
function part(parent, geo, radius, h, y, color, glow = false) {
  if (!palette.has(color))
    palette.set(
      color,
      glow
        ? new T.MeshBasicMaterial({
            color,
            transparent: true,
            depthWrite: false,
            blending: T.AdditiveBlending,
            toneMapped: false,
          })
        : new T.MeshStandardMaterial({
            color,
            metalness: 0.36,
            roughness: 0.39,
          }),
    );
  const mesh = new T.Mesh(geo, palette.get(color));
  mesh.position.y = y;
  mesh.scale.set(radius, h, radius);
  parent.add(mesh);
  return mesh;
}
// Stand Discovery upright on its own apron. Its source model points down -Z.
// The two solids and the three main engines share one animated exhaust root.
export function buildShuttle(register, orbiter, x, z, name) {
  const g = new T.Group(),
    motor = new T.Group();
  orbiter.rotation.x = Math.PI / 2;
  orbiter.position.set(0, 20, -1.5);
  g.add(orbiter, motor);
  const tank = new T.Group(),
    boosters = [];
  g.add(tank);
  part(tank, shell, 4, 36, 20, 0xba5c28).position.z = -4;
  part(tank, nose, 4, 9, 42.5, 0xca7137).position.z = -4;
  for (const y of [5, 31, 34])
    part(tank, shell, 4.04, 0.42, y, 0x883c20).position.z = -4;
  function nozzle(dx, dz, radius, parent = g) {
    const bell = part(parent, shell, radius, 1.9, 1.05, 0x252b39);
    bell.position.set(dx, 1.05, dz);
    for (const [scale, length, color] of [
      [1, 16, 0xff6318],
      [0.82, 11, 0xffcb78],
      [0.55, 7, 0xd2fcff],
    ]) {
      const flame = part(
        motor,
        plume,
        radius * scale,
        length,
        -length / 2,
        color,
        true,
      );
      if (parent !== g) flame.name = "solid plume";
      flame.position.set(dx, -length / 2, dz);
    }
  }
  for (const side of [-1, 1]) {
    const xx = side * 5.62;
    const solid = new T.Group();
    boosters.push(solid);
    g.add(solid);
    part(solid, shell, 1.62, 33, 18.5, 0xf4f3ed).position.set(xx, 18.5, -4);
    part(solid, nose, 1.62, 5, 37.5, 0xffffff).position.set(xx, 37.5, -4);
    for (const y of [2, 3, 10, 20, 30, 35])
      part(solid, shell, 1.65, 0.4, y, 0x272d38).position.set(xx, y, -4);
    nozzle(xx, -4, 1.72, solid);
    nozzle(side * 1.25, 2.7, 1.04);
  }
  nozzle(0, 4.7, 1.04);
  motor.visible = false;
  const r = register(
    "rocket",
    name + " / Discovery OV-103",
    { g, motor, side: 1, space: true, flight: "Ready", exhaustDensity: 10 },
    x,
    pad,
    z,
    14,
    13,
  );
  // Pool both solids and the external tank. Relative separation continues
  // after cutoff even when the pilot commands a return during ascent.
  let elapsed = 0,
    fall = 0;
  r.stage = (dt, reset) => {
    if (reset) {
      elapsed = fall = 0;
      r.separated = r.tankFree = false;
    }
    if (
      !reset &&
      !r.separated &&
      r.altKm >= 46 &&
      ["Ascent", "Insertion", "Orbit"].includes(r.flight)
    )
      r.separated = true;
    if (r.flight === "Escape" || r.flight === "Orbit") r.tankFree = true;
    if (r.glide) {
      elapsed = fall = 6;
    }
    if (r.separated) elapsed += dt;
    if (r.tankFree) fall += dt;
    for (const jet of motor.children)
      if (jet.name === "solid plume") jet.visible = !r.separated;
    boosters.forEach((b, i) => {
      const side = i ? 1 : -1;
      b.visible = elapsed < 5;
      b.position.set(side * elapsed * 6, -5 * elapsed ** 2, -elapsed * 2);
      b.rotation.z = -side * elapsed * 0.15;
    });
    tank.visible = fall < 5;
    tank.position.set(0, -4 * fall ** 2, -fall * 7);
    tank.rotation.x = -fall * 0.1;
  };
  r.gate = new V(x - 17, pad + 0.025, z + 32);
  r.root.visible = false;
}

export function buildRocket(register, x, z, name, side) {
  const g = new T.Group(),
    motor = new T.Group();
  part(g, shell, 3, 33, 18, 0xeceff3);
  part(g, shell, 3.02, 4, 25, 0x273349);
  part(g, shell, 3.04, 0.65, 22.7, 0xff7252);
  part(g, nose, 3, 9, 39, 0xf56242);
  part(g, shell, 3.15, 2, 1, 0x273349);
  for (const i of [-1, 1]) {
    part(g, shell, 0.66, 21, 12, 0xf56242).position.z = i * 3;
    part(g, nose, 0.66, 3, 24, 0xeceff3).position.z = i * 3;
  }
  part(motor, plume, 2.6, 16, -8, 0xff6318, true);
  part(motor, plume, 2.2, 10, -5, 0xffce82, true);
  part(motor, plume, 1.6, 6, -3, 0xb1faff, true);
  motor.visible = false;
  g.add(motor);
  const r = register(
    "rocket",
    name + " / Rocket 0" + (side === 1 ? 2 : 1),
    { g, side, motor, flight: "Ready" },
    x,
    pad,
    z,
    6,
    6.6,
  );
  r.gate = new V(x - side * 5.9, 0.08, z);
  r.root.visible = false;
}

export function stationDeck(box, board, solid, x, z, name) {
  const color = 0x27374d,
    light = 0x6ceffc,
    white = 0xc1d5e6;
  function tile(dx, h, dz, w, t, d, c, lit = false, collider = false) {
    box(x + dx, deck + h, z + dz, w, t, d, c, 0, lit, 0, collider);
  }
  // Clear right and left berths for vertical flight. Full-height glazing
  // on all sides prevents the player from jumping into the launch shafts.
  tile(0, -0.65, 0, 74, 1.3, 36, color, false, true);
  for (const side of [-1, 1]) {
    for (const h of [0.2, 1.2, 5.8]) {
      tile(side * 36.8, h, 0, 0.24, 0.19, 36, light, h === 1.2);
      tile(0, h, side * 17.8, 74, 0.19, 0.24, light, h === 1.2);
    }
    solid(x + side * 36.8, deck + 3, z, 0.24, 6, 36);
    solid(x, deck + 3, z + side * 17.8, 74, 6, 0.24);
    for (let i = -32; i <= 32; i += 8)
      tile(i, 3, side * 17.8, 0.36, 6, 0.4, white);
    for (let i = -16; i <= 16; i += 8)
      tile(side * 36.8, 3, i, 0.35, 6, 0.35, white);
    tile(0, 0.014, side * 2, 72, 0.02, 0.15, light, true);
    tile(side * 34, 0.016, 0, 4, 0.02, 3, 0xec8532);
    for (const col of [12, 22, 30]) {
      for (const dz of [-7, 7])
        tile(side * col, 3, dz, 1, 6, 1, white, false, true);
      tile(side * col, 6, 0, 1, 0.65, 15, white);
      tile(side * col, 5.65, 0, 0.36, 0.1, 10, light, true);
    }
    for (let k = 0; k < 8; k++)
      tile(side * (18 + k * 6), -0.75, -31, 5.85, 0.35, 20, 0x284d98);
    tile(side * 18, -1, -24, 2, 1, 18, white);
    tile(side * 39, -1, -31, 46, 1, 1, white);
    board(
      "AIRLOCK 0" + (side === 1 ? 2 : 1),
      "ENTER   /   ROCKET",
      x + side * 35,
      deck + 3.7,
      z,
      (-side * Math.PI) / 2,
      7,
      1.3,
    );
  }
  for (let n = -29; n <= 29; n += 2) tile(n, 0.023, 0, 0.56, 0.02, 0.13, white);
  tile(0, 0.62, -7, 5, 1.24, 1.65, 0x224661, false, true);
  tile(0, 1.26, -7, 5, 0.07, 1.7, light, true);
  board(
    "MEDICAL   +",
    "ENTER   /   RECOVER",
    x,
    deck + 2.75,
    z - 7,
    0,
    6,
    1.28,
  );
  board(
    name.toUpperCase() + "   /   ORBIT",
    "DECK 01    •    400 KM",
    x,
    deck + 4.5,
    z - 15.5,
    0,
    13,
    2.3,
  );
  consoles.push({ x, z: z - 7 });
}
