import { nitrous } from "./power.js";
import { curveAssist } from "../terrain/bends.js";
import {
  steeringLimit,
  turnAssist,
  roadPower,
  highSpeedBlend,
} from "./steering.js";
import { onRunway } from "../terrain/hubs.js";
import { isPaved } from "../terrain/route.js";
import { Vector3 as V, Quaternion, MathUtils } from "three";
import R from "../node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs";
const { damp, clamp } = MathUtils;
const specs = {
  // mass (kg), collision half-extents, centre height above model origin
  bike: [232, 0.31, 0.32, 0.91, 0.52],
  traffic: [1630, 0.91, 0.37, 2.1, 0.54],
  tank: [33400, 1.57, 0.51, 2.61, 0.69],
  boat: [1480, 1.12, 0.45, 3, 0.42],
  plane: [1130, 1.04, 0.55, 3.5, 0.61],
};
const axis = new V(0, 1, 0),
  zero = new V();
const forward = new V(),
  right = new V(),
  force = new V(),
  pos = new V(),
  rotation = new Quaternion();
const probe = new R.Ray(new V(), new V(0, -1, 0));

export function mountDynamics(sim, r) {
  const [mass, w, h, l, offset] = r.ship
    ? [125000, 3.8, 1.55, 15, 1.17]
    : specs[r.kind];
  const craft = sim.vehicle(
    new V(w, h, l),
    pos.copy(r.root.position).addScaledVector(axis, offset),
    rotation.setFromAxisAngle(axis, r.yaw),
    { mass, upright: true, damping: 0.35, friction: 0.22 },
  );
  const boat = r.kind === "boat",
    air = r.kind === "plane",
    tank = r.kind === "tank",
    bike = r.kind === "bike";
  let throttle = 0,
    bank = 0,
    pitch = 0,
    clock = 0,
    lean = 0;
  function reset(position = r.home, heading = 0) {
    r.root.position.copy(position);
    r.root.rotation.set(0, heading, 0, "YXZ");
    throttle =
      bank =
      pitch =
      r.v =
      r.throttle =
      r.turn =
      r.alt =
      r.speed =
      r.climb =
      lean =
        0;
    r.yaw = heading;
    if (air) {
      r.alt = position === r.home ? 0 : Math.max(0, position.y - 0.021);
      r.agl = r.alt;
      r.grounded = r.alt < 0.14;
      r.groundY = 0.02;
      r.flight = r.grounded ? "Runway" : "Glide";
    }
    craft.setTranslation(pos.copy(position).addScaledVector(axis, offset));
    craft.setRotation(rotation.setFromAxisAngle(axis, heading));
    craft.setLinvel(zero);
    craft.setAngvel(zero);
    r.body?.setTranslation(position, true);
    r.body?.setRotation(rotation, true);
  }
  function input(world, dt, gas, steer, brake, boost, elevator) {
    clock += dt;
    const yaw = r.yaw;
    forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.crossVectors(forward, axis);
    const velocity = craft.linvel(),
      speed = velocity.dot(forward),
      slip = velocity.dot(right),
      abs = Math.abs(speed);
    r.slip = Math.min(1, Math.abs(slip) / Math.max(4, abs));
    const p = craft.translation(),
      vertical = velocity.y;
    r.turn = damp(r.turn, steer, air || boat ? 3.6 : 7, dt);
    const assist =
      !brake && (r.kind === "traffic" || bike)
        ? Math.max(
            curveAssist(p, velocity, speed),
            turnAssist(speed, Math.max(0, Math.abs(r.turn) - 0.6)),
          )
        : 0;
    if ((bike || r.kind === "traffic") && r.engineOff) {
      gas = 0;
      boost = false;
    }
    const braking = brake || gas * speed < -0.25;
    boost = r.boost = assist < 0.02 && !!boost && gas > 0 && !braking;
    if (bike || r.kind === "traffic") boost = r.boost = nitrous(r, boost, dt);
    throttle = braking
      ? 0
      : damp(
          throttle,
          air ? Math.max(0, gas) : gas * Math.max(0, 1 - 4 * assist),
          air ? 2.8 : 6,
          dt,
        );
    r.throttle = Math.abs(throttle);
    let thrust = 0,
      side = 0,
      yForce = 0,
      yawRate = 0;
    if (boat) {
      // Hydrostatic restoring force about the waterline and planing lift.
      const wave =
        0.074 * Math.sin(1.64 * clock + p.x * 0.15) +
        0.043 * Math.sin(clock * 2.2 + p.z * 0.23);
      const depth = -0.83 + wave + offset - p.y;
      yForce = clamp(
        9.81 + depth * 33 - vertical * 6 + Math.min(2.9, speed * speed * 0.009),
        0,
        32,
      );
      thrust =
        throttle * (boost ? 9.1 : throttle > 0 ? 6.7 : 3.3) -
        speed * (0.24 / (1 + abs * 0.23) + 0.0066 * abs);
      side = -slip * (1.48 + 0.18 * Math.abs(slip));
      yawRate = r.turn * clamp(speed / 6, -1, 1) * (0.84 / (1 + abs * 0.019));
      if (r.ship) {
        thrust =
          throttle * (boost ? 2.4 : throttle > 0 ? 1.85 : 0.94) -
          speed * (0.075 + 0.006 * abs);
        yawRate *= 0.32;
      }
      thrust *= r.sailing || 1;
      bank = damp(
        bank,
        clamp(-yawRate * speed * 0.021, -0.33, 0.33) + wave * 0.36,
        4,
        dt,
      );
      pitch = damp(
        pitch,
        wave * 0.48 + 0.006 * speed + 0.012 * thrust,
        3.8,
        dt,
      );
    } else if (air) {
      // Ground support comes from the surface under the gear, not a world
      // boundary. The runway fallback covers unloaded tiles and legacy piers.
      const runway = onRunway(p);
      let deck = runway ? 0 : -0.83;
      if (p.y < 1600) {
        probe.origin.copy(p);
        const ground = world.castRay(
          probe,
          Math.min(1650, Math.max(4, p.y + 3)),
          true,
          R.QueryFilterFlags.ONLY_FIXED,
        );
        if (ground && ground.timeOfImpact > 0.05)
          deck = Math.max(deck, p.y - ground.timeOfImpact);
      }
      const clearance = p.y - offset - deck - 0.02;
      const onDeck = clearance < 0.14;
      const power = r.power || 0;
      const verticalLift = !!r.vtol;
      const rotationSpeed = verticalLift ? 0 : 24 + Math.min(18, power * 1.6);
      const maxSpeed = r.space
        ? 315
        : verticalLift
          ? 74 + power * 6
          : 74 + power * 12;
      const engine = 7.8 + power * 1.1;
      const drag = (engine * speed * abs) / (maxSpeed * maxSpeed);
      const brakeAir = braking || gas < 0;
      // Neutral throttle trims to the last flying speed. Airbrakes cancel
      // trim, allowing a shallow glide into a short runway.
      const cruising = !onDeck && !brakeAir && !gas;
      const trim = cruising ? clamp(drag + 0.005 * speed, 0, engine * 1.5) : 0;
      thrust = Math.max(throttle * engine * (boost ? 1.42 : 1), trim) - drag;
      if (onDeck) thrust -= Math.tanh(speed * 2) * 0.68;
      if (brakeAir)
        thrust -= clamp(speed / dt, -1, 1) * (onDeck ? 4 : brake ? 10 : 6);
      // Smooth vertical-speed trim, lift-limited below rotation speed.
      // Flare automatically near the surface; no altitude or map clamps.
      const climbRate = verticalLift
        ? r.space
          ? 51
          : 12
        : Math.min(62, 12 + power * 2.6);
      const sinkRate = Math.min(
        climbRate,
        1.55 + Math.max(0, clearance) * 0.55,
        Math.sqrt(2.4 + 10 * Math.max(0, clearance)),
      );
      const commanded =
        elevator >= 0 ? climbRate * elevator : sinkRate * elevator;
      const liftLimit = verticalLift
        ? r.space
          ? 52
          : 23
        : Math.min(36, 9.81 * (Math.max(0, speed) / rotationSpeed) ** 2);
      const airborne = clamp(clearance / 3, 0, 1);
      const maxBank = verticalLift ? 0.37 : power > 8 ? 1.04 : 0.84;
      bank = damp(bank, r.turn * maxBank * airborne, 3.9, dt);
      const targetLift =
        9.81 + (commanded - vertical) * (verticalLift ? 1.45 : 1.08);
      const gearForce = 9.81 - clearance * 142 - vertical * 19;
      yForce = clamp(
        targetLift,
        r.space ? -18 : 0,
        liftLimit * (verticalLift ? 1 : Math.cos(bank)),
      );
      if (clearance < 0.05) yForce = Math.max(yForce, clamp(gearForce, 0, 85));
      // Nosewheel authority blends into a banked turn. Rotorcraft can
      // still yaw in a hover. Correct slip without teleporting velocity.
      const taxi = r.turn * clamp(speed * 0.16, -0.78, 0.78);
      const coordinated = clamp(
        (9.81 * Math.tan(bank)) / Math.max(15, abs),
        -0.8,
        0.8,
      );
      yawRate = verticalLift
        ? r.turn * 0.78
        : taxi * (1 - airborne) + coordinated;
      side = clamp(-slip * (onDeck ? 10 : 4.8), -42, 42);
      const inclination = Math.atan2(vertical, Math.max(abs, 10));
      pitch = damp(
        pitch,
        airborne *
          clamp(
            verticalLift && !r.space
              ? -0.16 * throttle + 0.07 * elevator
              : inclination + 0.07 * elevator,
            -0.58,
            0.63,
          ),
        4.5,
        dt,
      );
      r.groundY = deck + 0.02;
      r.agl = Math.max(0, clearance);
      r.grounded = onDeck;
      r.flight = onDeck
        ? runway
          ? "Runway"
          : "Ground"
        : verticalLift && abs < 3
          ? "Hover"
          : speed < rotationSpeed && !verticalLift
            ? "Glide"
            : vertical > 1
              ? "Climb"
              : vertical < -1
                ? "Descent"
                : "Cruise";
    } else {
      // Independent wheel/track support rays. Jolt resolves wall impacts.
      // Keep a rider balance assist, with visible lean derived from lateral g.
      const half = tank ? 1.93 : bike ? 0.69 : 1.33;
      let front = 0,
        rear = 0,
        contacts = 0;
      for (const end of [-1, 1])
        for (const edge of [-1, 1]) {
          probe.origin
            .copy(p)
            .addScaledVector(forward, end * half)
            .addScaledVector(right, edge * w * 0.78);
          const hit = world.castRay(
            probe,
            offset + 0.45,
            true,
            R.QueryFilterFlags.ONLY_FIXED,
          );
          if (!hit) continue;
          const deflection = offset - hit.timeOfImpact;
          if (end > 0) front += deflection;
          else rear += deflection;
          yForce +=
            0.25 * clamp(9.81 + deflection * 168 - vertical * 18, 0, 48);
          contacts++;
        }
      const grip = (isPaved(p.x, p.z) ? 1 : 0.69) * contacts * 0.25;
      const motor = tank ? 4.9 : bike ? r.motor || 9.3 : r.supercar ? 9.5 : 6.7;
      const vmax = tank
        ? r.maxSpeed || 17
        : bike
          ? ((r.top || 198) + (boost ? 110 : 0)) / 3.6
          : r.supercar
            ? 76
            : 43;
      thrust =
        throttle *
          motor *
          (boost && tank ? 1.18 : boost && bike ? 1.65 : 1) *
          clamp((speed + 8) / 2, 0, 1) -
        (motor * (boost && bike ? 1.65 : 1) * speed * abs) / (vmax * vmax);
      thrust -= Math.tanh(speed * 2) * (gas ? 0.15 : tank ? 2 : 0.94);
      thrust += 9.81 * clamp((rear - front) / (4 * half), -0.6, 0.6);
      if (r.kind === "traffic" && throttle > 0 && !braking) {
        const blend = highSpeedBlend(speed);
        thrust =
          thrust * (1 - blend) +
          throttle *
            (blend *
              (roadPower(
                speed,
                boost,
                r.tune?.maxKmh ?? (r.supercar ? 310 : 195),
              ) +
                0.005 * speed) +
              (1 - blend) * (boost ? 7.8 : 0));
      }
      thrust *= grip;
      const gripLimit = (tank ? 6.6 : 13.5) * grip * (brake && !tank ? 0.5 : 1);
      side = clamp(-slip * (tank ? 5 : 10), -gripLimit, gripLimit);
      // Tracks counter-rotate at rest. Wheeled vehicles need forward motion.
      const steering = bike
        ? 0.51 / (1 + Math.pow(abs / 11, 1.57))
        : steeringLimit(abs * 3.6);
      if (bike || r.kind === "traffic") r.steer = r.turn * steering;
      const limit = Math.min(1.55, (bike ? 12 : 12.5) / Math.max(1, abs));
      yawRate =
        r.turn *
        (tank
          ? 1.06 / (1 + abs * 0.061)
          : clamp((speed * Math.tan(steering)) / (half * 2), -limit, limit)) *
        grip;
      lean = damp(lean, Math.atan2(speed * yawRate, 9.81), 6, dt);
      bank = lean * (bike ? 0.77 : tank ? -0.078 : -0.14);
      pitch = damp(
        pitch,
        clamp((front - rear) / (4 * half), -0.65, 0.65) + 0.006 * thrust,
        8,
        dt,
      );
    }
    if (!braking) thrust -= 11 * assist;
    if (braking)
      thrust -=
        clamp(speed / dt, -1, 1) *
        (boat ? 3.8 : air && !r.grounded ? 1.4 : tank ? 8 : 11);
    if (!gas && Math.abs(speed) < 0.09 && Math.abs(thrust) < 1.5)
      thrust = -speed / dt;
    const angular = craft.angvel().y;
    const inertia = (mass * (w * w + l * l)) / 3;
    craft.applyTorqueImpulse(
      force.set(
        0,
        (yawRate - angular) *
          inertia *
          (1 - Math.exp(-dt * (boat ? 2.8 : tank ? 4.5 : 8))),
        0,
      ),
    );
    force.copy(forward).multiplyScalar(thrust).addScaledVector(right, side);
    force.y = yForce;
    craft.applyImpulse(force.multiplyScalar(mass * dt));
  }
  function sync() {
    const p = r.root.position.copy(craft.translation());
    p.y -= offset;
    const q = craft.rotation();
    r.yaw = 2 * Math.atan2(q.y, q.w);
    r.root.rotation.set(pitch, r.yaw, bank, "YXZ");
    const velocity = craft.linvel();
    r.v = -Math.sin(r.yaw) * velocity.x - Math.cos(r.yaw) * velocity.z;
    r.speed = Math.hypot(velocity.x, velocity.z) * 3.6;
    if (r.speed < 0.08) r.speed = r.v = 0;
    if (air) {
      r.agl = Math.max(0, p.y - (r.groundY ?? 0.02));
      r.grounded = r.agl < 0.14;
      r.alt = r.grounded ? 0 : Math.max(0, p.y - 0.021);
      r.climb = velocity.y;
    }
    r.body?.setNextKinematicTranslation(p);
    r.body?.setNextKinematicRotation(q);
  }
  return { input, sync, reset, craft };
}
