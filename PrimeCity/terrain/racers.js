import { at, length, east, gateZ, radius } from "./route.js";

// State is independent of Three and wall-clock time. All racers share the
// player's fixed 60 Hz clock, including the time spent paused on the map.
const profiles = [
  {
    name: "KAI",
    paint: "#27e6be",
    vmax: 51,
    accel: 5.3,
    turn: 34.8,
    brake: 8.8,
  },
  {
    name: "SOL",
    paint: "#ffb43a",
    vmax: 56,
    accel: 4.9,
    turn: 32.2,
    brake: 8.4,
  },
  {
    name: "NOVA",
    paint: "#e078ff",
    vmax: 47,
    accel: 6.3,
    turn: 36.5,
    brake: 9.3,
  },
];
const lanes = [-9.1, -5.5, -1.82, 1.82, 5.5, 9.1];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const spacing = length / 1024;
const turns = Array.from({ length: 1024 }, (_, i) => {
  const a = at(i * spacing),
    b = at((i + 1) * spacing);
  return Math.cos(a.yaw - b.yaw) < 0.99998;
});
// Work backwards from each curve with v² = u² + 2as, so the driver lifts
// before entering the turn. Cache speeds instead of scanning bends per tick.
function speedPlan(profile) {
  const speeds = new Float32Array(turns.length);
  let v = profile.vmax;
  for (let i = turns.length - 1; i >= 0; i--) {
    v = turns[i]
      ? profile.turn
      : Math.min(profile.vmax, Math.sqrt(v * v + 2 * profile.brake * spacing));
    speeds[i] = v;
  }
  return speeds;
}
export function grid() {
  return profiles.map((profile, id) => ({
    ...profile,
    id,
    plan: speedPlan(profile),
    finish: 0,
  }));
}
export function stage(field, p, rollingSpeed) {
  const open = lanes.filter((l) => Math.abs(l - (p.x - east)) > 2.75);
  open.sort((a, b) => Math.abs(a) - Math.abs(b));
  field.forEach((car, i) => {
    const lane = open[i];
    Object.assign(car, {
      s: gateZ - p.z,
      lane,
      target: lane,
      speed: rollingSpeed,
      shift: 0,
      finish: 0,
      think: 0.15 + i * 0.07,
      passing: 0,
      braking: false,
    });
  });
}
// Refine the player's projected distance along the tangent. Limit projection
// to the current checkpoint interval so an off-road shortcut cannot gain rank.
export function trackPlayer(prev, p, step, progress, dt) {
  const lo = progress * step - 18,
    hi = (progress + 1) * step + 1;
  let s = clamp(prev.s, lo, hi);
  for (let i = 0; i < 3; i++) {
    const a = at(s);
    s = clamp(
      s - (p.x - a.x) * Math.sin(a.yaw) - (p.z - a.z) * Math.cos(a.yaw),
      lo,
      hi,
    );
  }
  const pose = at(s);
  prev.speed += 0.16 * (clamp((s - prev.s) / dt, -30, 110) - prev.speed);
  prev.s = s;
  prev.lane = prev.target =
    (p.x - pose.x) * Math.cos(pose.yaw) - (p.z - pose.z) * Math.sin(pose.yaw);
}
function chooseLane(driver, cars) {
  const city = driver.s > length - 720;
  let best = -Infinity,
    choice = driver.target;
  for (const lane of lanes) {
    if (city && Math.abs(lane) > 6) continue;
    const move = lane - driver.lane;
    if (Math.abs(move) > 4.6) continue;
    let merit = lane === driver.target ? 8 : 0;
    if (Math.abs(lane) > 6) merit -= 14;
    if (city && lane > 0) merit -= 12 + lane * 2.8;
    // Inner lanes shorten the path through a bend. Hold the chosen lane
    // unless another car makes the gap unsafe or constrains the pace.
    if (turns[Math.floor((driver.s + 75) / spacing) % 1024])
      merit -= lane * 2.8;
    let clear = true;
    for (const other of cars) {
      if (other === driver) continue;
      const dx = Math.abs(other.lane - lane);
      const gap = other.s - driver.s;
      if (Math.min(dx, Math.abs(other.target - lane)) > 2.6) continue;
      const forecast = gap + 1.2 * (other.speed - driver.speed);
      if (
        Math.abs(move) > 1.5 &&
        Math.min(gap, forecast) < 9 &&
        Math.max(gap, forecast) > -8
      ) {
        clear = false;
        break;
      }
      if (gap > 0 && gap < 56)
        merit -=
          (56 - gap) * (0.55 + clamp(driver.speed - other.speed, 0, 15) * 0.07);
    }
    if (clear && merit > best) {
      choice = lane;
      best = merit;
    }
  }
  if (choice !== driver.target) {
    driver.target = choice;
    driver.passing++;
  }
}
export function advance(field, player, traffic, dt, time) {
  const cars = [...field, player, ...traffic];
  for (const car of field) {
    if (car.finish) continue;
    car.think -= dt;
    if (car.think <= 0) {
      car.think = 0.17;
      chooseLane(car, cars);
    }
    const sample = Math.max(0, Math.min(1023, Math.floor(car.s / spacing)));
    let desired = car.plan[sample],
      limit = Infinity;
    for (const other of cars) {
      if (car === other) continue;
      const gap = other.s - car.s;
      if (gap <= 0 || gap > 120 || Math.abs(other.lane - car.lane) > 2.35)
        continue;
      const room = Math.max(0, gap - 6.3);
      desired = Math.min(
        desired,
        Math.sqrt(Math.max(0, other.speed) ** 2 + 2 * car.brake * room),
        Math.max(0, other.speed) + room * 1.35,
      );
      // Prevent a kinematic rival rear-ending a stationary car after a sudden
      // cut-in. Side and rear contacts with the player's chassis use Jolt.
      limit = Math.min(limit, Math.max(0, gap - 5.1));
    }
    const delta = clamp(
      desired - car.speed,
      -car.brake * dt,
      car.accel * (1 - 0.57 * (car.speed / car.vmax) ** 2) * dt,
    );
    car.braking = delta < -0.02;
    car.speed = Math.max(0, car.speed + delta);
    const lateral = clamp((car.target - car.lane) * 2, -3.55, 3.55);
    car.shift += clamp(lateral - car.shift, -6.7 * dt, 6.7 * dt);
    car.lane += car.shift * dt;
    const scale = turns[sample] ? radius / (radius + car.lane) : 1;
    const step = Math.min(
      limit,
      Math.sqrt(Math.max(0, car.speed ** 2 - car.shift ** 2)) * scale * dt,
    );
    car.s += step;
    if (car.s >= length) car.finish = time - ((car.s - length) / step) * dt;
  }
}
export function standings(field, player, elapsed, done) {
  const entries = [
    ...field,
    { name: "YOU", s: player.s, finish: done ? elapsed : 0 },
  ];
  entries.sort(
    (a, b) => (a.finish || Infinity) - (b.finish || Infinity) || b.s - a.s,
  );
  return entries.map((a) => a.name);
}
