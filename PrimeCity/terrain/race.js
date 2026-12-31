import { at, length, gateZ } from "./route.js";
// Ordered gates stop shortcuts across the city counting as a completed lap.
const count = 36;
export const gates = Array.from({ length: count + 1 }, (_, i) =>
  at((length * i) / count),
);
export const raceState = {
  active: false,
  progress: 0,
  time: 0,
  best: 0,
  armed: false,
  position: 0,
  order: [],
  results: null,
};
export function tickRace(dt, p, driving) {
  const r = raceState;
  if (!driving) {
    r.active = r.armed = false;
    return;
  }
  if (!r.active) {
    if (Math.abs(p.x - 108) < 12 && p.z > gateZ && p.z < gateZ + 45)
      r.armed = true;
    if (Math.abs(p.x - 108) > 14 || p.z > gateZ + 50 || p.z < gateZ - 10)
      r.armed = false;
    if (!r.armed || p.z > gateZ) return;
    Object.assign(r, { active: true, armed: false, progress: 0, time: 0 });
    return "start";
  }
  r.time += dt;
  const next = gates[r.progress + 1],
    d = Math.hypot(next.x - p.x, next.z - p.z);
  if (d > 270 || r.time > 600) {
    r.active = false;
    return "abandon";
  }
  if (d > 17 || Math.abs(p.y - next.y) > 4) return;
  if (r.progress === count - 1 && p.z > gateZ) return;
  if (++r.progress === count) {
    r.active = false;
    if (!r.best || r.time < r.best) {
      r.best = r.time;
      return "best";
    }
    return "finish";
  }
  return "checkpoint";
}
