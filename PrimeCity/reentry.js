import { T, V, keys, pressed, clamp } from "./core.js";
import { hubs } from "./terrain/hubs.js";
import { arrivals } from "./terrain/airfield.js";
const smooth = T.MathUtils.smoothstep;
// Circular two-body orbit, with the rotating Earth below an inclined track.
export function advanceOrbit(r, seconds) {
  const radius = 6371 + 400;
  const n = Math.sqrt(398600.44 / radius ** 3);
  r.period = (2 * Math.PI) / n;
  r.orbitTime = (r.orbitTime || 0) + seconds * (r.warp || 1);
  r.orbitPhase = r.orbitTime * n;
  r.kmps = n * radius;
  r.escapeRatio = r.kmps / r.escapeKmps;
  r.speed = r.kmps * 3.6;
}
export function missionKeys(r, notify) {
  if (pressed.has("KeyJ") && r.space && !r.glide) {
    r.airport = ((r.airport ?? -1) + 1) % (hubs.length + 1);
    notify(
      r.airport === hubs.length
        ? "Return to pad"
        : hubs[r.airport][0] + " · runway 36 · S to return",
    );
  }
  if (pressed.has("KeyU")) r.warp = r.warp === 60 ? 1 : 60;
}
export function resetEntry(r) {
  Object.assign(r, {
    capture: false,
    orbitTime: 0,
    orbitPhase: 0,
    warp: 1,
    heat: 0,
    nose: 0,
    glide: false,
    yaw: 0,
    bank: 0,
  });
  if (r.g) {
    r.g.rotation.set(0, 0, 0);
    r.g.position.set(0, 0, 0);
  }
  if (r.glideCollider) {
    r.collider.setHalfExtents(new V(7, 20.9, 6.5));
    r.collider.setTranslationWrtParent(new V(0, 21, 0));
    r.glideCollider = false;
  }
  if (r.padGate) r.gate.copy(r.padGate);
}
export function orient(r, dt, returning) {
  if (!r.g) return;
  const h = r.altKm;
  r.heat = returning ? smooth(h, 14, 51) * (1 - smooth(h, 74, 124)) : 0;
  const runway = r.space && hubs[r.airport];
  const target = returning
    ? -(runway ? 2.47 : 2.96) * smooth(h, 6, 39)
    : r.capture
      ? -Math.PI / 2
      : 0;
  r.nose = T.MathUtils.damp(r.nose || 0, target, 2.5, dt);
  r.g.rotation.x = r.nose;
  r.g.position.set(0, 20 - 20 * Math.cos(r.nose), -20 * Math.sin(r.nose));
}
export function beginApproach(r) {
  const [city, x, z] = hubs[r.airport];
  r.runway = { city, x: x + arrivals, z };
  r.glide = true;
  r.capture = false;
  r.v = 101;
  r.yaw = r.bank = 0;
  r.heat = 0;
  r.manual = false;
  r.flight = "Final";
  r.climb = -13;
  r.motor.visible = false;
  r.glideCollider = !!r.collider;
  r.collider?.setHalfExtents(new V(9, 3, 17));
  r.collider?.setTranslationWrtParent(new V(0, 3, 0));
  r.root.position.set(x + arrivals, 156, z + 1490);
  r.stage?.(0, false);
}
export function glide(r, dt) {
  const p = r.root.position,
    a = r.runway;
  const steer = Number(!!keys.KeyA) - Number(!!keys.KeyD);
  const pitch = Number(!!keys.ArrowUp) - Number(!!keys.ArrowDown);
  if (
    steer ||
    pitch ||
    keys.KeyW ||
    keys.Space ||
    ["ArrowUp", "ArrowDown", "KeyA", "KeyD", "Space"].some((code) =>
      pressed.has(code),
    )
  )
    r.manual = true;
  if (pressed.has("KeyO")) r.manual = false;
  const height = Math.max(0, p.y - 0.055),
    ground = height < 0.001;
  const remaining = p.z - a.z - 320;
  const speed = ground
    ? 0
    : r.manual
      ? keys.Space
        ? 57
        : keys.KeyW
          ? 113
          : 80
      : clamp(74 + remaining * 0.022, 69, 101);
  r.v = T.MathUtils.damp(
    r.v,
    speed,
    ground ? (keys.Space ? 2 : 0.52) : 0.48,
    dt,
  );
  if (ground && r.v < 0.8) r.v = 0;
  const bank = ground ? 0 : steer * 0.44;
  r.bank = T.MathUtils.damp(r.bank, bank, 4, dt);
  r.yaw += dt * (ground ? steer * 0.25 : r.bank * 0.66);
  if (!r.manual)
    r.yaw = T.MathUtils.damp(
      r.yaw,
      Math.atan2(p.x - a.x, Math.max(remaining * 0.5, 32)),
      3,
      dt,
    );
  const autoSink = (-r.v * height) / Math.max(remaining, 12);
  r.climb = ground
    ? 0
    : T.MathUtils.damp(
        r.climb,
        r.manual ? -r.v * 0.132 + pitch * 13 : clamp(autoSink, -17, -2),
        3,
        dt,
      );
  p.x -= Math.sin(r.yaw) * r.v * dt;
  p.z -= Math.cos(r.yaw) * r.v * dt;
  p.y = Math.max(0.055, p.y + dt * r.climb);
  if (p.y <= 0.056 && (Math.abs(p.x - a.x) > 23 || Math.abs(p.z - a.z) > 535)) {
    beginApproach(r);
    r.missed = 2;
    return;
  }
  r.missed = Math.max(0, (r.missed || 0) - dt);
  r.flight = ground
    ? r.v
      ? "Rollout"
      : "Landed"
    : r.manual
      ? "Manual"
      : "Final";
  r.alt = Math.max(0, p.y - 0.055);
  r.altKm = r.alt / 1000;
  r.kmps = r.v / 1000;
  r.speed = r.v * 3.6;
  r.escapeRatio = r.v / 125;
  const tilt = -Math.PI / 2 + Math.atan2(r.climb, Math.max(1, r.v)) * 0.5;
  r.g.rotation.set(tilt, r.yaw, r.bank, "YZX");
  r.g.position.set(0, -20, 1.5).applyQuaternion(r.g.quaternion);
  r.gate.set(p.x - 14, p.y, p.z);
}
export function glideHelp(r) {
  const p = r.root.position,
    a = r.runway;
  if (r.flight === "Landed")
    return a.city + " · Enter exit · T reset to launch pad";
  if (r.missed) return "Missed runway · approach restarted";
  return (
    a.city +
    " RWY 36 · " +
    Math.round(p.z - a.z - 320) +
    " m · " +
    Math.round(p.x - a.x) +
    " m lateral · " +
    r.flight +
    " · A/D steer · ↑/↓ pitch · Space brake"
  );
}
