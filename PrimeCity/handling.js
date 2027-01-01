import { nitrous } from "./physics/power.js";
import { curveAssist } from "./terrain/bends.js";
import {
  steeringLimit,
  turnAssist,
  roadPower,
  highSpeedBlend,
} from "./physics/steering.js";
import { isPaved } from "./terrain/route.js";
import { Vector3 as V, Quaternion, MathUtils } from "three";
import R from "./node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs";
const { damp, clamp } = MathUtils;
const ratios = [0, 3.6, 2.36, 1.64, 1.23, 0.98, 0.79];
// Body-space convention: -Z forward, +Y up. SI units throughout.
export function handling(world, body, wheels, d) {
  const up = new V(),
    vel = new V(),
    forward = new V(),
    side = new V(),
    axis = new V(),
    torque = new V(),
    q = new Quaternion();
  const ray = new R.Ray(new V(), new V());
  for (const w of wheels)
    Object.assign(w, {
      origin: new V(),
      point: new V(),
      velocity: new V(),
      f: new V(),
      side: new V(),
      force: new V(),
    });
  let held = 0,
    gas = 0,
    brake = 0,
    drift = 0,
    reverseWait = 0,
    shift = 0,
    reverse = false;
  function reset() {
    held = gas = brake = drift = reverseWait = shift = 0;
    reverse = false;
    d.steer = 0;
    d.gear = 1;
    d.rpm = 900;
    d.throttle = 0;
  }
  function step(input, steer, hand, boost, park, dt) {
    q.copy(body.rotation());
    up.set(0, 1, 0).applyQuaternion(q);
    forward.set(0, 0, -1).applyQuaternion(q);
    side.crossVectors(forward, up);
    vel.copy(body.linvel());
    const speed = vel.dot(forward),
      abs = Math.abs(speed),
      lateral = vel.dot(side),
      yaw = axis.copy(body.angvel()).dot(up);
    d.speed = Math.hypot(speed, lateral) * 3.6;
    // Brake to a stop before selecting the opposite direction. Never apply
    // residual accelerator torque during braking or coasting through zero.
    const position = body.translation();
    held =
      steer && !hand
        ? Math.sign(steer) *
          Math.min(
            0.6,
            (held * steer > 0 ? Math.abs(held) : 0) + dt * Math.abs(steer),
          )
        : 0;
    const assist = hand
      ? 0
      : Math.max(
          curveAssist(position, vel, speed),
          turnAssist(speed, Math.abs(held)),
        );
    const opposite = input * speed < -0.36;
    if (input === -1 && !opposite && !reverse) {
      reverseWait += dt;
      if (reverseWait > 0.17) reverse = true;
    } else reverseWait = 0;
    if ((input === 1 && !opposite) || park) reverse = false;
    const stopping = park || opposite || (input < 0 && !reverse);
    brake = damp(brake, stopping ? 1 : assist, stopping ? 18 : 30, dt);
    gas = stopping
      ? 0
      : damp(gas, input * Math.max(0, 1 - 4 * assist), input ? 8 : 16, dt);
    drift = damp(drift, hand ? 1 : 0, hand ? 10 : 4.1, dt);
    d.reverse = reverse || speed < -0.55;
    d.throttle = Math.abs(gas);
    d.brake = brake;
    d.hand = drift;
    d.slip = Math.abs(lateral) / (3 + abs);
    const lock = steeringLimit(d.speed);
    const correction =
      speed > 4 ? clamp(Math.atan2(lateral, speed) * 0.42, -0.22, 0.22) : 0;
    d.steer = damp(
      d.steer,
      clamp(steer * lock - correction * (1 - 0.65 * drift), -lock, lock),
      steer ? 14 - 5 * clamp(d.speed / 145, 0, 1) : 19,
      dt,
    );
    shift = Math.max(0, shift - dt);
    const rpm = abs * (reverse ? 3.4 : ratios[d.gear]) * 98;
    if (!d.manual && !shift && !reverse) {
      const next = clamp(d.gear + (rpm > 7050 ? 1 : rpm < 3050 ? -1 : 0), 1, 6);
      if (next !== d.gear) {
        d.gear = next;
        shift = 0.16;
      }
    }
    d.rpm = damp(d.rpm, clamp(rpm + Math.abs(gas) * 490, 900, 8150), 19, dt);
    const tune = d.tune;
    d.boost =
      assist < 0.02 && !!boost && input > 0 && !stopping && !hand && !reverse;
    const blend =
      !reverse && (!d.manual || d.gear === 6) ? highSpeedBlend(speed) : 0;
    const drive =
      (1 - blend) *
      gas *
      (reverse ? 2.25 : ratios[d.gear]) *
      (tune?.drive ?? 3400) *
      (1 + ((tune?.highPower ?? 1) - 1) * clamp((abs - 28) / 22, 0, 1)) *
      (shift > 0.08 ? 0.67 : 1) *
      (reverse ? clamp((14 - abs) / 2, 0, 1) : clamp((8150 - rpm) / 470, 0, 1));
    let contacts = 0;
    // Compute all contact velocities before any impulse changes the chassis.
    for (const w of wheels) {
      w.origin.set(w.x, 0.15, w.z).applyQuaternion(q).add(position);
      ray.origin.copy(w.origin);
      ray.dir.copy(up).negate();
      const hit = world.castRay(ray, 0.89, true, R.QueryFilterFlags.ONLY_FIXED);
      w.travel = hit?.timeOfImpact ?? 0.89;
      w.compression = 0.8 - w.travel;
      w.grounded = !!hit && up.y > 0.1;
      w.spin =
        (w.spin - ((speed * dt) / 0.34) * (w.z > 0 ? 1 - drift : 1)) %
        (2 * Math.PI);
      if (!w.grounded) continue;
      contacts++;
      w.point.copy(w.origin).addScaledVector(up, -w.travel);
      w.velocity.copy(body.velocityAtPoint(w.point));
    }
    for (let i = 0; i < 4; i++) {
      const w = wheels[i];
      if (!w.grounded) continue;
      const front = i < 2,
        other = wheels[i ^ 1],
        bump = w.velocity.dot(up);
      const load = clamp(
        w.spring * w.compression -
          w.damper * (bump > 0 ? 1.12 : 0.9) * bump +
          (other.grounded ? 7800 * (w.compression - other.compression) : 0),
        0,
        17500,
      );
      w.f.copy(forward).applyAxisAngle(up, front ? d.steer : 0);
      w.side.crossVectors(w.f, up);
      const long = w.velocity.dot(w.f),
        lat = w.velocity.dot(w.side);
      // Torque bias, front brake bias, and combined slip at each contact.
      const rolling = park ? 0 : 65 + (input === 0 ? 205 : 0);
      const fx =
        drive *
          (front ? (tune?.bias ?? 0.31) : 1 - (tune?.bias ?? 0.31)) *
          0.5 -
        Math.tanh(long * 1.7) *
          (brake * (front ? 5700 : 3730) +
            rolling +
            (front ? 0 : drift * 3300));
      const surface =
        (isPaved(w.point.x, w.point.z) ? 1 : 0.72) * (tune?.grip ?? 1);
      const grip = front
        ? 1.28
        : 1.36 - 0.97 * drift - 0.17 * Math.tanh(2 * d.slip);
      const fy =
        -load *
        surface *
        grip *
        Math.tanh(lat / (1.05 + Math.abs(long) * 0.069));
      w.force.copy(w.f).multiplyScalar(fx).addScaledVector(w.side, fy);
      w.force.clampLength(
        0,
        load * surface * (front ? 1.32 : 1.36 - 0.59 * drift),
      );
      w.force.addScaledVector(up, load);
      body.applyImpulseAtPoint(w.force.multiplyScalar(dt), w.point, true);
    }
    d.boost = nitrous(d, d.boost && contacts >= 2, dt);
    if (contacts >= 2 && gas > 0 && !hand && !reverse) {
      const mass = tune?.mass ?? 1450;
      const resistance =
        ((tune?.drag ?? 0.62) * speed * speed + 260) / mass + 0.005 * speed;
      const acceleration =
        blend * (roadPower(speed, d.boost, tune?.maxKmh) + resistance) +
        (1 - blend) * (d.boost ? 7.8 : 0);
      body.applyImpulse(
        torque
          .copy(forward)
          .multiplyScalar((mass * acceleration * gas * dt * contacts) / 4),
        true,
      );
    }
    // Soften excessive yaw after a slide and kill very low-speed parking creep.
    if (contacts >= 2) {
      const limit = (hand ? 1.9 : 1.08) + Math.max(0, 15 - abs) * 0.045;
      const excess = yaw - clamp(yaw, -limit, limit);
      body.applyTorqueImpulse(
        torque
          .copy(up)
          .multiplyScalar(
            -dt * (excess * 7400 + yaw * (steer || hand ? 95 : 1250)),
          ),
        true,
      );
      if (contacts === 4 && !input && d.speed < 0.6 && up.y > 0.999) {
        body.setLinvel({ x: 0, y: body.linvel().y, z: 0 }, true);
      }
    }
    body.applyImpulse(
      vel.multiplyScalar(-(tune?.drag ?? 0.62) * vel.length() * dt),
      true,
    );
  }
  return { step, reset };
}
