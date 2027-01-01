import { T, V, damp, clamp } from "./core.js";
const { sin, cos, PI } = Math,
  tau = 2 * PI;
export const gestures = [
  "Wave",
  "Salute",
  "Hands up",
  "Cheer",
  "Shrug",
  "Dance",
];
const sm = (t, a, b) => T.MathUtils.smoothstep(t, a, b);
export function animate({
  root,
  hips,
  spine,
  arms,
  elbows,
  legs,
  knees,
  socket,
  head,
  feet,
}) {
  let clock = 0,
    phase = 0,
    crouch = 0,
    pace = 0,
    aim = 0,
    air = 0,
    lean = 0;
  const dir = new V(),
    bend = new V(),
    end = new V(),
    upper = new V(),
    local = new V(),
    axis = new V(),
    q = new T.Quaternion(),
    inv = new T.Quaternion();
  const ground = [0, 0];
  const pole = new V();
  // Analytic two-link solve in the chest frame. The pole sets which way
  // the elbow bends, including when the hand crosses the chest.
  function reach(i, x, y, z, px, py, pz, weight) {
    const sign = i ? 1 : -1,
      arm = arms[i],
      forearm = elbows[i];
    end.set(x, y, z).sub(arm.position);
    const length = clamp(end.length(), 0.084, 0.583);
    dir.copy(end).normalize();
    end.copy(dir).multiplyScalar(length);
    pole.set(px, py, pz);
    bend.copy(pole).addScaledVector(dir, -dir.dot(pole)).normalize();
    const along =
      (0.32 * 0.32 - 0.264 * 0.264 + length * length) / (2 * length);
    upper
      .copy(dir)
      .multiplyScalar(along)
      .addScaledVector(
        bend,
        Math.sqrt(Math.max(0, 0.32 * 0.32 - along * along)),
      );
    local.copy(end).sub(upper).normalize();
    axis.set(sign, 0, 0);
    q.setFromUnitVectors(axis, upper.normalize());
    arm.quaternion.slerp(q, weight);
    local.applyQuaternion(inv.copy(q).invert());
    forearm.quaternion.slerp(q.setFromUnitVectors(axis, local), weight);
  }
  root.pose = (
    dt,
    speed,
    focused = false,
    recoil = 0,
    reload = 0,
    jump = false,
    enter = false,
    low = false,
    pitch = 0,
    a = {},
  ) => {
    const name = a.move || "",
      t = a.progress || 0;
    const w = sm(t, 0, 0.17) * (1 - sm(t, 0.78, 1)),
      roll = name === "Roll",
      punch = name === "Punch";
    const run = sm(speed, 1.7, 4.7),
      sprint = sm(speed, 4.8, 7.5),
      dance = name === "Dance" ? w : 0;
    const rear = a.backward ? -1 : 1;
    clock += dt;
    // Distance-based phase keeps planted feet from cycling while stopped.
    phase += ((dt * speed * tau) / (1.72 + run * 0.87 + sprint * 0.92)) * rear;
    pace = damp(pace, clamp(speed / 1.38, 0, 1), 15, dt);
    air = damp(air, jump ? 1 : 0, 18, dt);
    aim = damp(aim, focused || reload || recoil > 0.02 ? 1 : 0, 22, dt);
    crouch = damp(crouch, low && !jump ? 1 : 0, 13, dt);
    lean = damp(lean, clamp(a.strafe || 0, -1, 1), 10, dt);
    const gait = pace * (1 - air) * (1 - dance),
      step = sin(phase) * gait;
    const tuck = roll ? w : 0;
    const landing = a.land || 0;
    const load = reload ? sin(PI * clamp(reload / 1.45, 0, 1)) : 0;
    const jab = punch ? sm(t, 0.09, 0.4) * (1 - sm(t, 0.42, 0.83)) : 0;
    const hand = a.hand || 0;
    const beat = sin(t * 8 * PI);
    const door = enter ? sin(PI * (a.door || 0)) : 0;
    hips.position.set(
      0.024 * step + 0.112 * dance * beat,
      0.95 -
        0.158 * crouch +
        0.005 * sin(clock * 2.8) -
        0.029 * gait * cos(2 * phase) -
        0.115 * landing -
        0.42 * tuck -
        0.21 * door -
        0.06 * dance * Math.abs(beat),
      0,
    );
    hips.rotation.set(
      roll ? -tau * sm(t, 0.07, 0.93) : 0,
      -step * 0.115,
      0.026 * step + 0.09 * dance * beat,
    );
    spine.rotation.set(
      -0.13 * (a.accel || 0) -
        0.2 * crouch -
        0.09 * run -
        0.18 * sprint +
        recoil * 0.45 -
        0.43 * door -
        0.42 * tuck -
        0.34 * landing -
        0.21 * jab -
        0.28 * air,
      0.24 * step * (1 - aim) +
        0.13 * aim +
        0.45 * dance * beat +
        (hand ? 1 : -1) * 0.61 * jab +
        0.64 * door,
      0.23 * (a.turn || 0) - 0.12 * lean + 0.08 * dance * beat,
    );
    head.rotation.set(
      (a.speaking?Math.sin(clock*8.1)*.072+Math.sin(clock*15.1)*.022:0) -pitch * 0.63 + 0.09 * run + 0.08 * crouch + 0.1 * dance * beat,
      -spine.rotation.y * 0.6 +
        0.12 * sin(clock * 1.13) * (1 - pace) * (1 - aim),
      -0.11 * beat * dance,
    );
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1,
        swing = step * sign,
        fold = Math.max(0, -cos(phase) * sign) * gait;
      const knee = fold * (0.69 + 0.68 * run + 0.39 * sprint);
      legs[i].rotation.set(
        0.57 * crouch +
          swing * (0.46 + 0.26 * run + 0.13 * sprint) +
          knee * 0.36 +
          landing * 0.47 +
          air * (i ? 0.95 : 0.34) +
          tuck * 1.65 +
          0.6 * door +
          0.38 * dance * (1 + sign * beat),
        0,
        lean * swing * 0.36 + sign * (0.026 + 0.18 * dance),
      );
      knees[i].rotation.x =
        -1.13 * crouch -
        knee -
        0.97 * landing -
        0.93 * air -
        tuck * 2.19 -
        0.91 * door -
        0.66 * dance;
      feet[i].rotation.x =
        0.41 * knee - 0.12 * swing + 0.56 * crouch + 0.45 * landing;
      // Two-link leg solve during the support phase. Keep the sole level,
      // blend away during toe-off, jumping, vaulting or authored actions.
      if (a.feetHeight && !roll && !enter && !dance) {
        ground[i] = damp(ground[i], a.feetHeight[i], 22, dt);
        const support =
          (1 - air) * (1 - sm(fold, 0.06, 0.58)) * (1 - 0.48 * sprint);
        const lift = 0.102 + ground[i];
        const reachY = hips.position.y - 0.04 - lift;
        const forward = swing * (0.246 + 0.11 * run);
        const r = clamp(Math.hypot(reachY, forward), 0.28, 0.8199);
        const flex = Math.acos(
          clamp((r * r - 0.45 * 0.45 - 0.37 * 0.37) / (2 * 0.45 * 0.37), -1, 1),
        );
        const hip =
          Math.atan2(forward, reachY) +
          Math.atan2(0.37 * sin(flex), 0.45 + 0.37 * cos(flex));
        legs[i].rotation.x += support * (hip - legs[i].rotation.x);
        knees[i].rotation.x += support * (-flex - knees[i].rotation.x);
        feet[i].rotation.x += support * (flex - hip - feet[i].rotation.x);
      }
      arms[i].rotation.set(
        -swing * (0.35 + 0.43 * run) - 0.12 - 0.41 * run + 0.25 * air,
        0,
        -sign * (1.43 - 0.32 * air - 0.2 * sprint),
        "YXZ",
      );
      elbows[i].rotation.set(0, sign * (0.2 + 0.92 * run + 0.27 * sprint), 0);
      if (aim > 0.002) {
        const gripX = i ? 0.128 : 0.082,
          gripZ = i ? (a.fps ? -0.39 : -0.291) : -0.425;
        reach(
          i,
          gripX + (i ? 0.03 : -0.02) * load,
          (i ? 0.327 : 0.3) +
            gripZ * sin(pitch) -
            load * (i ? 0.08 : 0.245) +
            recoil * 0.29,
          gripZ * cos(pitch) + load * (i ? 0.09 : 0.26) + recoil * 0.33,
          sign * 0.43,
          -1,
          0.5,
          aim,
        );
      }
      if (tuck || enter)
        reach(i, sign * 0.16, 0.19, -0.33, sign, -1, 0.2, tuck || door);
      if (a.guard) reach(i, sign * 0.174, 0.376, -0.304, sign, -1, 0.2, 1);
      if (a.driving) {
        hips.position.set(0, 0.39, 0);
        hips.rotation.set(0, 0, 0);
        spine.rotation.set(0.105, 0, 0);
        head.rotation.set(-0.09, -a.turn * 0.12, 0);
        legs[i].rotation.set(1.76, 0, sign * 0.1);
        knees[i].rotation.x = -0.91;
        feet[i].rotation.x = -0.36;
        const angle = a.turn * 0.93;
        reach(
          i,
          sign * 0.206 * cos(angle),
          0.205 + sign * 0.206 * sin(angle),
          -0.446,
          sign,
          -1,
          0.26,
          1,
        );
      }
      if (a.bike) {
        hips.position.set(0, 0.79, 0.1);
        spine.rotation.set(-0.38, 0, 0);
        legs[i].rotation.set(1.18, 0, sign * 0.32);
        knees[i].rotation.x = -1.69;
        feet[i].rotation.x = 0.5;
        reach(i, sign * 0.32, 0.16, -0.45, sign, -1, 0.46, 1);
      }
      if (a.swimming) {
        const ph = clock * 4.4 + i * PI;
        hips.rotation.x = -0.46;
        spine.rotation.x = 0.14;
        head.rotation.x = 0.34;
        legs[i].rotation.x = 0.2 + 0.25 * sin(ph);
        knees[i].rotation.x = -0.34 + 0.2 * cos(ph);
        reach(
          i,
          sign * (0.43 + 0.16 * sin(ph)),
          0.33 + 0.14 * cos(ph),
          -0.36 + 0.28 * sin(ph),
          sign,
          -1,
          0,
          1,
        );
      }
      if (!w || a.swimming) continue;
      if (punch || a.guard)
        reach(
          i,
          sign * 0.15,
          0.442,
          0.0 - 0.265 - (hand === i ? 0.254 * jab : 0),
          sign * 0.7,
          -1,
          0,
          w,
        );
      if (name === "Wave" && i)
        reach(
          i,
          0.38 + 0.14 * sin(6 * PI * t),
          0.795,
          -0.11,
          1,
          -0.45,
          -0.2,
          w,
        );
      if (name === "Salute" && i)
        reach(i, 0.092, 0.633, -0.128, 1, -0.3, -0.6, w);
      if (name === "Hands up")
        reach(i, sign * 0.39, 0.864, -0.086, sign, -0.45, 0, w);
      if (name === "Cheer")
        reach(
          i,
          sign * 0.24,
          0.854 + 0.122 * sin(6 * PI * t),
          -0.146,
          sign,
          -0.4,
          0,
          w,
        );
      if (name === "Shrug")
        reach(i, sign * 0.6, 0.406, -0.26, sign, -1, 0.3, w);
      if (name === "Dance")
        reach(
          i,
          sign * 0.38,
          0.47 + sign * 0.31 * beat,
          -0.32,
          sign,
          -0.65,
          0,
          w,
        );

      if (name === "Flinch")
        reach(i, sign * 0.1, 0.51, -0.22, sign, -1, 0.1, w);
    }
    // Keep the magazine tilted towards the support hand while reloading.
    if (socket.children.length) {
      q.copy(spine.quaternion)
        .multiply(arms[1].quaternion)
        .multiply(elbows[1].quaternion)
        .invert();
      socket.rotation.set(
        -1.31 * (1 - aim) + recoil - pitch * aim + 0.24 * load,
        0.25 * load,
        0.69 * load,
        "YXZ",
      );
      socket.quaternion.premultiply(q);
    }
  };
  root.pose(0.1, 0);
  return root;
}
