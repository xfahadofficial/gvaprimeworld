// Deterministic simulation. Coordinates use metres on the XZ street grid.
export const blocks = [-216, -108, 0, 108],
  avenues = [...blocks, 216];
const nearest = (list, x) =>
  list.reduce((a, b) => (Math.abs(x - a) <= Math.abs(x - b) ? a : b));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function snap(p) {
  const x = nearest(blocks, p.x),
    z = nearest(avenues, p.z);
  return Math.abs(x - p.x) < Math.abs(z - p.z)
    ? { x, z: p.z, vertical: true }
    : { x: p.x, z, vertical: false };
}
// Project endpoints to streets. Parallel streets need a connecting cross street.
export function route(from, to) {
  const a = snap(from),
    b = snap(to),
    points = [from, a];
  if (a.vertical !== b.vertical)
    points.push(a.vertical ? { x: a.x, z: b.z } : { x: b.x, z: a.z });
  else if (a.vertical && a.x !== b.x) {
    const z = nearest(avenues, (a.z + b.z) / 2);
    points.push({ x: a.x, z }, { x: b.x, z });
  } else if (!a.vertical && a.z !== b.z) {
    const x = nearest(blocks, (a.x + b.x) / 2);
    points.push({ x, z: a.z }, { x, z: b.z });
  }
  points.push(b, to);
  return points.filter((p, i) => !i || dist(points[i - 1], p) > 0.01);
}
const stop = (x, z, label, mode = "drive") => ({ x, z, label, mode });
export const jobs = [
  {
    title: "Neon Express",
    kind: "Courier",
    pay: 650,
    brief:
      "Collect a parcel on foot. Drive it to the marina and park in the ring.",
    stops: [
      stop(11.1, 54, "Collect the parcel", "foot"),
      stop(106, 42, "Park at Marina Bay", "park"),
    ],
  },
  {
    title: "Westside Circuit",
    kind: "Time trial",
    pay: 1250,
    limit: 55,
    brief: "Cross the start gate in a car. Hit all five gates in 55 seconds.",
    stops: [
      stop(2, 27, "Cross the start gate"),
      stop(0, -102, "North gate"),
      stop(-106, -108, "West Point"),
      stop(-108, 101, "South bend"),
      stop(-4, 108, "Ocean turn"),
      stop(2, 27, "Finish line"),
    ],
  },
  {
    title: "After Hours",
    kind: "Escape",
    pay: 1800,
    brief:
      "Pick up a flagged car part. Break police contact, then park at the workshop.",
    stops: [
      stop(3, -36, "Pick up the part", "alarm"),
      stop(-106, 56, "Park at West Point", "park"),
    ],
  },
];
export function contract(id) {
  const spec = jobs[id];
  return {
    id,
    spec,
    step: 0,
    left: null,
    get goal() {
      return spec.stops[this.step];
    },
    tick(dt, p, inside, speed, hot) {
      if (!this.goal) return;
      if (this.left !== null && (this.left -= dt) <= 0) {
        this.step = spec.stops.length;
        return "expired";
      }
      const g = this.goal;
      if (dist(p, g) > (g.mode === "foot" ? 2.6 : g.mode === "park" ? 6 : 10))
        return;
      if (
        (g.mode === "foot") === inside ||
        (g.mode === "park" && (speed > 5 || hot))
      )
        return;
      if (this.step++ === 0 && spec.limit) this.left = spec.limit;
      return !this.goal ? "paid" : g.mode === "alarm" ? "alarm" : "next";
    },
  };
}

// One report per incident. A burst of gunfire does not create a star per bullet.
export function newCase() {
  return {
    stars: 0,
    delay: 0,
    severity: 0,
    cooldown: 0,
    last: { x: 0, z: 0 },
    seen: false,
    left: 0,
    report(p, level, direct = false) {
      this.last = { x: p.x, z: p.z };
      if (this.stars || direct) {
        this.stars = Math.min(
          6,
          Math.max(this.stars + Number(!this.cooldown), level, this.severity),
        );
        this.cooldown = 5;
        this.delay = this.severity = 0;
        this.left = 8 + this.stars * 3;
        return;
      }
      if (!this.delay) this.delay = 2.25;
      this.severity = Math.max(this.severity, level);
    },
    tick(dt, p, visible) {
      this.cooldown = Math.max(0, this.cooldown - dt);
      if (this.delay && (this.delay -= dt) <= 0)
        this.report(this.last, this.severity, true);
      this.seen = !!this.stars && visible;
      if (!this.stars) return;
      if (this.seen) {
        this.last = { x: p.x, z: p.z };
        this.left = 8 + this.stars * 3;
      } else if ((this.left -= dt) <= 0) {
        this.stars = this.left = this.cooldown = 0;
        return "clear";
      }
    },
  };
}
export const heat = newCase();
