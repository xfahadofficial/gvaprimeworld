import { sports, sportBike } from "./motorcycles.js";
import {
  guideRocket,
  rocketCamera,
  rocketHelp,
  rocketDynamics,
} from "./orbit.js";
import { hubs } from "./terrain/hubs.js";
import { sim } from "./physics/world.js";
import { hull, body as playerCar } from "./drive.js";
import { solid } from "./core.js";
import { mountDynamics } from "./physics/mounts.js";
import {
  T,
  V,
  R,
  scene,
  camera,
  world,
  keys as k,
  pressed,
  clamp,
  shadow,
} from "./core.js";
import { heat } from "./dispatch.js";
import {
  freighter,
  bike,
  panzer,
  launch,
  plane,
  airfield,
} from "./rideModels.js";
import { emitter } from "./rendering/light.js";
// Independent mounts keep the tuned car chassis and all parked vehicles intact.
export const rides = [];
const vertical = new V(0, 1, 0);
let field;
export function register(kind, name, parts, x, y, z, width = 0, length = 0) {
  const root = new T.Group();
  root.add(parts.g);
  scene.add(root);
  root.position.set(x, y, z);
  const r = {
    ...parts,
    kind,
    name,
    root,
    home: root.position.clone(),
    yaw: 0,
    v: 0,
    turn: 0,
    rpm: 0,
    alt: 0,
    view: 0,
    climb: 0,
    cool: 0,
  };
  if (width) {
    r.body = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z),
    );
    r.collider = world.createCollider(
      R.ColliderDesc.cuboid(
        width * 0.5,
        kind === "rocket" ? 20.9 : 0.49,
        length * 0.5,
      ).setTranslation(0, kind === "rocket" ? 21 : 0.53, 0),
      r.body,
    );
    // The ground contact decal floats above water and follows planes in flight.
    if (kind !== "boat" && kind !== "plane" && kind !== "rocket")
      shadow(root, width * 1.8, length * 1.3);
  }
  rides.push(r);
  return r;
}
export const readyRides = (async () => {
  field = airfield();
  // Both timber boarding jetties in rideModels.airfield extend beyond
  // the mainland collider. Match their deck at +0.135 and prevent
  // swimmers from becoming trapped beneath the planks.
  for (const z of [55, 101]) solid(128, -0.865, z, 7, 2, 3);
  solid(194, -0.44, 0, 26, 0.88, 400);
  const tank = register(
    "tank",
    "Panzer 08",
    panzer(),
    -5.8,
    0.0,
    -24,
    3.3,
    5.35,
  );
  tank.burst = emitter(tank.turret, 0xffad36, 3.5, 3.5);
  tank.burst.position.set(0, 0.51, -4.45);
  const vessel = register("boat", "Marina launch", launch(), 146, -0.83, 55);
  vessel.gate = new V(122, 0.15, 55);
  const cargo = register(
    "boat",
    "Port 07 freighter",
    freighter(),
    219,
    -0.83,
    430,
  );
  cargo.gate = new V(121, 0.15, 430);
  const sky = register("plane", "Coastal prop", plane(), 194, 0.02, 153);
  sky.gate = new V(122, 0.15, 101);
  try {
    register("bike", "Bajaj Pulsar", await bike(), 6.8, 0.02, 71, 0.64, 1.92);
  } catch (e) {
    console.warn("Bike unavailable", e);
  }
  for (const [i, spec] of sports.entries()) {
    try {
      const bike = register(
        "bike",
        spec[0],
        await sportBike(spec),
        6.8,
        0.02,
        65 - i * 6,
        0.72,
        2,
      );
      bike.root.visible = false;
    } catch (e) {
      console.warn("Bike unavailable", spec[0], e);
    }
  }
  for (const r of rides) r.root.visible = false;
})();
export const gate = (r) => r.gate || r.root.position;
export function parkRide(s) {
  if (s.ride) {
    s.ride.v = 0;
    s.ride.dynamics?.craft.destroy();
    s.ride.dynamics = null;
    s.ride = null;
  }
}
export function nearestRide(p, actors, max) {
  let best = null,
    limit = max;
  for (const r of rides) {
    let d = Math.min(gate(r).distanceTo(p), r.root.position.distanceTo(p));
    // Discovery's boarding marker is away from the launch stack. Measure
    // reach from the solid hull too, since its centre is inside the boosters.
    if (r.space && r.root.position.distanceToSquared(p) < 16 * 16) {
      const nearest = r.collider.projectPoint(p, true).point;
      d = Math.min(d, p.distanceTo(nearest));
    }
    if (
      d < limit &&
      d < (r.kind === "plane" ? 6 : r.kind === "tank" ? 4 : 3.25)
    ) {
      limit = d;
      best = r;
    }
  }
  for (const a of actors) {
    if (a.type !== "traffic") continue;
    const d = a.m.position.distanceTo(p);
    if (d < limit && d < 3.75) {
      limit = d;
      best = {
        name: a.siren ? "Patrol" : a.m.name || "Street vehicle",
        traffic: a,
      };
    }
  }
  return best;
}
export function board(s, r, actors) {
  const takeoverSpeed = r.traffic?.cruise || 0;
  if (r.traffic) {
    const a = r.traffic;
    if (a.regional) a.taken = true;
    actors.splice(actors.indexOf(a), 1);
    r = {
      kind: "traffic",
      name: r.name,
      root: a.m,
      supercar: !!a.supercar,
      wheels: a.wheels,
      body: a.body,
      collider: a.collider,
      home: a.m.position.clone(),
      v: 0,
      turn: 0,
      yaw: a.m.rotation.y,
      view: 0,
      alt: 0,
    };
    rides.push(r);
    if (a.siren) for (const glow of a.siren) glow.visible = false;
    heat.report(a.m.position, a.siren ? 3 : 1, true);
  }
  document.getElementById("toast").textContent = "";
  r.root.visible = true;
  r.dynamics =
    r.kind === "rocket" ? rocketDynamics(sim, r) : mountDynamics(sim, r);
  r.speed = takeoverSpeed * 3.6;
  if (takeoverSpeed)
    r.dynamics.craft.setLinvel(
      new V(0, 0, -takeoverSpeed).applyAxisAngle(vertical, r.yaw),
    );
  r.rpm = 950;
  r.gear = 1;
  r.reverse = false;
  Object.assign(s, {
    inside: true,
    ride: r,
    aim: false,
    cover: null,
    stealth: false,
    nearRide: null,
    move: "",
    yaw: r.yaw,
  });
}
export function outside(r) {
  if (r.port && r.kind === "boat") {
    const p = r.root.position;
    for (const [, x, z] of hubs)
      if (Math.abs(p.x - (x - 400)) < 88 && p.z > z + 25 && p.z < z + 365) {
        r.gate.set(
          x - 396,
          0.02,
          z + clamp(Math.round((p.z - z - 110) / 75), 0, 2) * 75 + 110,
        );
        return r.gate.clone();
      }
    // Disembarking offshore should leave the swimmer alongside the actual boat.
    r.gate
      .copy(p)
      .add(new V(r.ship ? 5 : 2, 0, 0).applyAxisAngle(vertical, r.yaw));
    return r.gate.clone();
  }

  if (
    r.kind === "plane" &&
    (r.port || r.root.position.distanceTo(r.home) > 12)
  ) {
    r.gate
      .copy(r.root.position)
      .add(
        new V(r.space ? -20 : -2.8, 0, r.space ? -19 : 0).applyAxisAngle(
          vertical,
          r.yaw,
        ),
      );
    return r.gate.clone();
  }
  if (r.gate) return r.gate.clone().add(new V(-0.55, 0, -1));
  const left = r.kind === "tank" ? 2.4 : r.kind === "bike" ? 1.22 : 1.92;
  const p = r.root.position;
  for (const side of [-1, 1]) {
    const dir = new V(side, 0, 0).applyAxisAngle(vertical, r.yaw);
    if (
      !world.castRay(
        new R.Ray(p.clone().add(new V(0, 0.95, 0)), dir),
        left + 0.4,
        true,
        undefined,
        undefined,
        r.collider,
      )
    )
      return p.clone().addScaledVector(dir, left);
  }
  return r.home.clone().add(new V(0, 0, 4));
}
export function visibility(p, s) {
  field.visible = p.x > 60;
  for (const r of rides)
    r.root.visible =
      r === s.ride ||
      p.distanceToSquared(r.root.position) <
        (r.kind === "rocket"
          ? 580
          : r.ship
            ? 275
            : r.kind === "plane"
              ? 180
              : r.kind === "tank"
                ? 62
                : 84) **
          2;
}
export function driveRide(dt, s, notify) {
  const r = s.ride,
    p = r.root.position;

  if (r.kind === "rocket") return guideRocket(r, dt, notify);
  const air = r.kind === "plane",
    tank = r.kind === "tank",
    boat = r.kind === "boat",
    moto = r.kind === "bike";
  const throttle = +!!k.KeyW - +!!k.KeyS,
    steer = +!!k.KeyA - +!!k.KeyD,
    brake = k.Space;
  if (pressed.has("KeyV")) r.view = (r.view + 1) % 3;
  const reset = (moto && pressed.has("KeyR")) || pressed.has("KeyT") || (!air && p.y < -3);
  if (reset) {
    r.dynamics.reset();
    if (tank) r.turret.rotation.y = 0;
  }
  if (boat && (p.x < 127 || p.x > 105500 || p.z < -3980 || p.z > 1600)) {
    r.dynamics.reset();
    notify("Returned to marina");
  }
  r.dynamics.input(
    world,
    dt,
    reset ? 0 : throttle,
    steer,
    brake,
    k.ShiftLeft || k.ShiftRight,
    +!!k.ArrowUp - !!k.ArrowDown,
  );
  const speed = Math.abs(r.v);
  if (air) r.prop.rotation.z -= dt * (4 + speed * 1.42);
  if (moto) {
    for (const [i, t] of r.tires.entries()) {
      t.rotation.order = "YXZ";
      t.rotation.x -= (r.v * dt) / (t.userData.radius || 0.34);
      t.rotation.y = i ? 0 : (r.steer ?? r.turn * 0.28);
    }
  } else if (tank) {
    r.turret.rotation.y += dt * (+!!k.KeyQ - +!!k.KeyE) * 1.45;
    for (const [i, n] of r.rollers.entries())
      n.rotation.x -= (dt * (r.v + (i < 7 ? -1 : 1) * r.turn * 1.5)) / 0.36;
    r.cool = Math.max(0, r.cool - dt);
    if ((k.fire || pressed.has("Fire")) && !r.cool) {
      r.cool = 1.2;
      const dir = new V(0, 0, -1).applyAxisAngle(
        vertical,
        r.yaw + r.turret.rotation.y,
      );
      const hit = world.castRay(
        new R.Ray(p.clone().add(new V(0, 1.93, 0)), dir),
        130,
        true,
        undefined,
        undefined,
        r.collider,
      );
      const body = hit?.collider.parent();
      r.dynamics.craft.applyImpulse(dir.clone().multiplyScalar(-12700));
      if (hit?.collider === hull)
        playerCar.applyImpulse(dir.multiplyScalar(5300));
      else if (body?.isDynamic())
        body.applyImpulse(dir.multiplyScalar(5300), true);
      notify(
        hit
          ? "Cannon impact · " + Math.round(hit.timeOfImpact) + " m"
          : "Cannon fired",
      );
      heat.report(p, 3, true);
    }
    r.burst.visible = r.cool > 1.05;
  }
  s.yaw = r.yaw;

  if (r.kind === "traffic" && r.wheels)
    for (const w of r.wheels) {
      w.pivot.rotation.set(
        w.pivot.rotation.x - (r.v * dt) / w.radius,
        w.front ? (r.steer ?? r.turn * 0.42) : 0,
        0,
        "YXZ",
      );
    }
  r.gear = clamp(1 + Math.floor(r.speed / 32), 1, 6);
  r.reverse = r.v < 0;
  r.rpm = air ? 900 + speed * 65 : 950 + (r.speed % 32) * 165;
  if (moto) {
    const ratio = r.speed / (r.top || 198);
    r.gear = clamp(1 + Math.floor(ratio * 6), 1, 6);
    r.rpm = r.engineOff
      ? 0
      : Math.min(
          r.redline || 11000,
          1300 +
            Math.max(0.14 * (r.throttle || 0), (ratio * 6) / r.gear) *
              ((r.redline || 11000) - 1300),
        );
  }
  if (pressed.has("Enter")) {
    if ((air ? !r.grounded : r.alt > 0.1) || r.speed > 5)
      notify(air ? "Land and stop first" : "Stop before exiting");
    else return outside(r);
  }
}
export function chaseRide(r, p, input, look, pivot) {
  if (r.kind === "rocket") return rocketCamera(r, p, input, pivot);
  const air = r.kind === "plane",
    tank = r.kind === "tank",
    boat = r.kind === "boat";
  const base = r.length
    ? Math.max(10, r.length * 1.55)
    : r.ship
      ? 48
      : air
        ? 16
        : boat
          ? 12
          : tank
            ? 10
            : r.kind === "bike"
              ? 4.7
              : 6;
  const h = r.length
    ? Math.max(1.9, r.length * 0.15)
    : r.ship
      ? 8.9
      : air
        ? 2.1
        : boat
          ? 2
          : tank
            ? 1.88
            : 1.2;
  pivot.y += h;
  const heading = r.yaw + (tank ? r.turret.rotation.y : 0);
  const angle = heading + (look ? Math.PI : input.orbit);
  const distant = r.view === 1,
    close = r.view === 2 && !look;
  const dist = close ? 0.5 : base * (distant ? 1.54 : 1);
  const height = close
    ? tank
      ? 0.83
      : boat
        ? 1.32
        : air
          ? 1.15
          : 0.64
    : dist * 0.345;
  camera.position
    .set(0, height, dist)
    .applyEuler(new T.Euler(-input.elevation, angle, 0, "YXZ"))
    .add(pivot);
  const target = new V(
    0,
    air ? Math.sin(r.root.rotation.x) * 3 : 0,
    -(close ? 12 : 3),
  )
    .applyAxisAngle(vertical, angle)
    .add(pivot);
  camera.lookAt(target);
}
export function rideHelp(r) {
  if (r.kind === "rocket") return rocketHelp(r);
  return (
    {
      tank: "Q / E   Turret   ·   Click   Fire",
      plane:
        (r.flight || "Runway") +
        "   ·   W + ↑ climb   ·   A/D turn   ·   ↓ descend   ·   Space brake   ·   " +
        Math.round(r.agl || 0) +
        " m AGL",
      boat: "W / S   Thrust   ·   A / D   Rudder",
      bike: "W / S   Throttle   ·   A / D   Lean",
      traffic: "WASD   Drive",
    }[r.kind] +
    "   ·   V   View   ·   R   Recover · Shift   Boost   ·   Enter   Exit"
  );
}
