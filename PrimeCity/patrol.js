import { at, length, grade, rampX, gateZ } from "./terrain/route.js";
// Directed travel on a two-way street graph. Commit at turn-in instead of
// snapping the car to the closest road each time the suspect moves.
const roads = [],
  junctions = [];
const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
function junction(x, z) {
  const old = junctions.find((p) => p.x === x && p.z === z);
  if (old) return old;
  const p = { x, z, id: junctions.length, adj: [] };
  junctions.push(p);
  return p;
}
function link(a, b) {
  const len = dist(a, b);
  function directed(s, t) {
    const dx = (t.x - s.x) / len,
      dz = (t.z - s.z) / len;
    const e = { a: s, b: t, len, dx, dz, yaw: Math.atan2(-dx, -dz) };
    s.adj.push(e);
    return e;
  }
  const e = directed(a, b),
    r = directed(b, a);
  e.back = r;
  r.back = e;
  roads.push(e);
}
for (const x of [-216, -108, 0, 108]) {
  for (let z = -540; z <= 540; z += 108) {
    const p = junction(x, z);
    if (z < 540) link(p, junction(x, z + 108));
    if (x < 0 || (x === 0 && Math.abs(z) <= 216)) link(p, junction(x + 108, z));
  }
}
// Keep to the Pacific highway's graded surface, including its two ramps.
let prev = junction(108, -540);
const start = 540 + gateZ,
  end = length - 540 + gateZ;
for (let i = 1; i <= 100; i++) {
  const { x, z } = at(start + ((end - start) * i) / 100);
  const p = i === 100 ? junction(108, 540) : junction(x, z);
  link(prev, p);
  prev = p;
}
for (const sign of [-1, 1]) {
  let p = junction(0, 324 * sign);
  for (let i = 1; i <= 8; i++) {
    const z = 324 + i * 27,
      n = i === 8 ? junction(108, z * sign) : junction(rampX(z), z * sign);
    link(p, n);
    p = n;
  }
}
const along = (e, p) => (p.x - e.a.x) * e.dx + (p.z - e.a.z) * e.dz;
const lane = 2.35,
  corner = 7.5;
function point(e, s, w = lane) {
  return { x: e.a.x + e.dx * s - e.dz * w, z: e.a.z + e.dz * s + e.dx * w };
}
function closest(p) {
  let distance = Infinity,
    e,
    s;
  for (const r of roads) {
    const t = clamp(along(r, p), 0, r.len),
      d = dist(p, point(r, t, 0));
    if (d < distance) {
      distance = d;
      e = r;
      s = t;
    }
  }
  return { distance, e, s };
}
// Route costs are updated at 4 Hz. The route stays valid on the opposite
// side of an intersection even as the goal edge changes.
function plan(a, target) {
  const g = closest(target),
    cost = a.cost;
  cost.fill(Infinity);
  cost[g.e.a.id] = g.s;
  cost[g.e.b.id] = g.e.len - g.s;
  const open = [g.e.a, g.e.b];
  for (let i = 0; i < open.length; i++) {
    const p = open[i];
    for (const e of p.adj) {
      const d = cost[p.id] + e.len;
      if (d < cost[e.b.id]) {
        cost[e.b.id] = d;
        open.push(e.b);
      }
    }
  }
  a.goal = g;
}
function branch(a) {
  const e = a.edge;
  let best = null,
    min = Infinity;
  for (const n of e.b.adj) {
    let d = n.len + a.cost[n.b.id];
    if (n === a.goal.e) d = a.goal.s;
    if (n.back === a.goal.e) d = n.len - a.goal.s;
    if (n === e.back && e.b.adj.length > 1) d += 22;
    if (d < min) {
      min = d;
      best = n;
    }
  }
  return best;
}
// Junctions use a cubic with incoming/outgoing tangents. Sample by arc
// length to keep metres per second independent of curve shape.
function turn(e, n) {
  const start = point(e, e.len - corner),
    end = point(n, corner);
  const dot = e.dx * n.dx + e.dz * n.dz;
  const arm = dot < -0.8 ? 5.7 : dot > 0.8 ? 5 : 4.5;
  const c1 = point(e, e.len - corner + arm),
    c2 = point(n, corner - arm);
  const track = [{ ...start, s: 0, yaw: e.yaw }];
  for (let i = 1; i <= 32; i++) {
    const t = i / 32,
      u = 1 - t;

    const blend = (k) =>
      start[k] * u ** 3 +
      3 * c1[k] * t * u * u +
      3 * c2[k] * t * t * u +
      end[k] * t ** 3;
    const tangent = (k) =>
      (c1[k] - start[k]) * u * u +
      2 * (c2[k] - c1[k]) * t * u +
      (end[k] - c2[k]) * t * t;
    const p = {
      x: blend("x"),
      z: blend("z"),
      yaw: Math.atan2(-tangent("x"), -tangent("z")),
    };
    p.s = track[i - 1].s + dist(track[i - 1], p);
    track.push(p);
  }
  return { track, len: track[32].s, next: n, s: 0 };
}
function sample(a) {
  if (!a.curve) return { ...point(a.edge, a.s), yaw: a.edge.yaw };
  const { track, s } = a.curve;
  let i = 1;
  while (i < 32 && track[i].s < s) i++;
  const p = track[i - 1],
    q = track[i],
    k = (s - p.s) / (q.s - p.s);
  return {
    x: p.x + (q.x - p.x) * k,
    z: p.z + (q.z - p.z) * k,
    yaw:
      p.yaw + Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw)) * k,
  };
}
function pose(a) {
  const p = sample(a);
  return { ...p, y: grade(p.x) + 0.05, speed: a.speed };
}
export function patrolStart(target) {
  let { e, s, distance } = closest(target);
  // No street car dispatch into the bay, runways or off-road mountains.
  if (distance > 23) return;
  const side = (target.z - e.a.z) * e.dx - (target.x - e.a.x) * e.dz;
  if (side < -0.5 || (Math.abs(side) <= 0.5 && s < e.len - s)) {
    s = e.len - s;
    e = e.back;
  }
  let behind = 57;
  while (s < behind) {
    behind -= s;
    const previous = e.a.adj.filter((n) => n !== e).map((n) => n.back);
    if (!previous.length) {
      e = e.back;
      s = e.len;
      behind = Math.min(e.len, 57);
      break;
    }
    e = previous.reduce((a, b) =>
      (a.dx - b.dx) * e.dx + (a.dz - b.dz) * e.dz > 0 ? a : b,
    );
    s = e.len;
  }
  const a = {
    s: clamp(s - behind, 0, e.len - corner),
    edge: e,
    speed: 10,
    cost: new Float64Array(junctions.length),
    think: 0,
  };
  return { driver: a, ...pose(a) };
}
export function patrolTick(a, dt, target, wanted, clearance = Infinity) {
  a.think -= dt;
  if (a.think <= 0) {
    plan(a, target);
    a.think = 0.25;
  }
  const e = a.edge,
    left = Math.max(0, e.len - a.s - corner);
  const next =
    a.curve?.next ||
    (wanted
      ? branch(a)
      : e.b.adj.reduce((n, m) =>
          (n.dx - m.dx) * e.dx + (n.dz - m.dz) * e.dz >= 0 ? n : m,
        ));
  const dot = e.dx * next.dx + e.dz * next.dz;
  const cap = wanted ? 15 + 2 * wanted : 10;
  const turnSpeed = dot < -0.8 ? 3.6 : dot < 0.8 ? 6.5 : cap;
  let speed = Math.min(cap, Math.sqrt(turnSpeed ** 2 + 14 * left));
  const p = sample(a);
  const to = dist(p, target);
  if (wanted && to < 55) {
    // Slow before contact, then hold just inside arrest range. A suspect
    // standing on the sidewalk is handled by the officers on foot.
    const direct =
      (target.x - p.x) * -Math.sin(p.yaw) + (target.z - p.z) * -Math.cos(p.yaw);
    const gap = Math.max(0, to - 4.32);
    if (direct >= 0 || to <= 4.5)
      speed = Math.min(speed, Math.sqrt(14 * gap), gap * 2.2);
  }
  speed = Math.min(speed, Math.sqrt(16 * Math.max(0, clearance - 5)));
  a.speed += clamp(speed - a.speed, -10 * dt, 5 * dt);
  const travel = a.speed * dt;
  if (!a.curve) {
    a.s += travel;
    if (a.s >= e.len - corner) {
      a.curve = turn(e, next);
      a.curve.s = a.s - (e.len - corner);
    }
  } else a.curve.s += travel;
  if (a.curve && a.curve.s >= a.curve.len) {
    a.s = corner + (a.curve.s - a.curve.len);
    a.edge = a.curve.next;
    a.curve = null;
  }
  return pose(a);
}
