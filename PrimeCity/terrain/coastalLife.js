import {spawnClear} from "./clearance.js";
import { hubs, metros, highwayZ } from "./hubs.js";
// Allocate residents from the existing rig pool. Only relocate actors well
// off-camera, and preserve original traffic routes for the mainland.
const addresses = [],
  junctions = new Map();
const key = ([x, z]) => Math.round(x) + ":" + Math.round(z);
export function streetsForActors(roads, transient = false) {
  const owned = transient ? new Set() : null;
  for (const [name, width, line] of roads) {
    if (/RAMP|CSWY| ALY| CT$/.test(name)) continue;
    for (let j = 1; j < line.length; j++) {
      const a = line[j - 1],
        b = line[j],
        l = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (l < 1) continue;
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        const s = {
          from,
          to,
          l,
          name,
          width,
          dx: (to[0] - from[0]) / l,
          dz: (to[1] - from[1]) / l,
        };
        if (owned) owned.add(s);
        if (l > (transient ? 15 : 42)) addresses.push(s);
        const k = key(from);
        if (!junctions.has(k)) junctions.set(k, []);
        junctions.get(k).push(s);
      }
    }
  }
  if (owned)
    return () => {
      for (const segment of owned) {
        const k = key(segment.from),
          row = junctions.get(k);
        row.splice(row.indexOf(segment), 1);
        if (!row.length) junctions.delete(k);
      }
      let count = 0;
      for (const a of addresses) if (!owned.has(a)) addresses[count++] = a;
      addresses.length = count;
    };
}
const point = (s, d, side) => [
  s.from[0] + s.dx * d - s.dz * side,
  s.from[1] + s.dz * d + s.dx * side,
];
function route(start, lane) {
  let a = start;
  const path = [];
  for (let j = 0; j < 28; j++) {
    path.push(point(a, a.l - 1, Math.min(lane, a.width * 0.5 - 1)));
    const next = junctions.get(key(a.to)) || [];
    let best = -1,
      chosen;
    for (const b of next) {
      const score = a.dx * b.dx + a.dz * b.dz + (b.name === a.name ? 0.24 : 0);
      if (score > best) {
        best = score;
        chosen = b;
      }
    }
    if (!chosen) break;
    a = chosen;
  }
  return path;
}
function place(a, x, z, angle) {
  const m = a.m;
  m.position.set(x, 0.045, z);
  m.rotation.y = angle;
  a.body.setTranslation(m.position, true);
  a.body.setRotation(m.quaternion, true);
}
let sequence = 0;
// Recycle existing traffic beyond the visibility horizon. Keep the two
// overtaking lanes open and preserve each car's city route for the return.
function expressTraffic(p, actors,sight) {
  let n = 0;
  for (const a of actors) {
    if (a.type !== "traffic" || a.siren) continue;
    const i = n++,
      dir = i % 2 ? -1 : 1,
      outer = (i >> 1) % 2;
    const z = highwayZ + dir * (outer ? 12.85 : 7.92);
    const pos = a.m.position;
    if (
      a.express &&
      (Math.abs(pos.x - p.x) < 398 || (pos.x-p.x)*(sight?.velocity.x||0)>0 && Math.abs(pos.x-p.x)<820) &&
      Math.abs(pos.z - highwayZ) < 16 &&
      a.cruise > 0
    )
      continue;
    if (pos.distanceToSquared(p) < 365 ** 2) continue;
    const first = !a.express;
    const ahead = first
      ? ((Math.floor(i / 2) + Math.floor(i / 4)) % 2 === 0 ? 1 : -1) *
        (48 + Math.floor(i / 4) * 55 + 13 * (i % 2))
      : Math.sign(p.x - pos.x) * 382;
    let x = p.x + ahead;
    if(!spawnClear(p,x,z,sight))x=p.x+Math.sign(ahead)*(361+i*17);
    for (let retry = 0; retry < 4; retry++) {
      if (
        !actors.some(
          (b) =>
            b !== a &&
            Math.abs(b.m.position.z - z) < 3 &&
            Math.abs(b.m.position.x - x) < 29,
        )
      )
        break;
      x += Math.sign(ahead) * 32;
    }
    if (x < 4500 || x > 104960 || Math.abs(x - p.x) > 820 || !spawnClear(p,x,z,sight)) continue;
    a.homeStreet ??= {
      path: a.path,
      index: a.index,
      x: pos.x,
      z: pos.z,
      yaw: a.m.rotation.y,
    };
    a.express = (outer ? 19 : 27) + (i % 4);
    a.cruise = a.express;
    a.path = [[dir > 0 ? 104986 : 4484, z]];
    a.index = 0;
    place(a, x, z, (-dir * Math.PI) / 2);
  }
}
export function beachPopulation(p, actors,sight) {
  if (p.x > 4500 && p.x < 104960 && Math.abs(p.z - highwayZ) < 35) {
    expressTraffic(p, actors,sight);
    return true;
  }
  for (const a of actors)
    if (a.express && a.m.position.distanceToSquared(p) > 365 ** 2)
      a.express = 0;

  if (
    p.x < 680 &&
    !hubs.some(([, x, z]) => Math.abs(p.x - x) < 410 && Math.abs(p.z - z) < 550)
  ) {
    for (const a of actors)
      if (a.homeStreet) {
        const h = a.homeStreet;
        if(!spawnClear(p,h.x,h.z,sight))continue;
        a.path = h.path;
        a.index = h.index;
        place(a, h.x, h.z, h.yaw);
        a.homeStreet = null;
        a.express = 0;
      }
    return false;
  }
  const nearby = [];
  for (const s of addresses) {
    const d = (p.x - s.from[0]) * s.dx + (p.z - s.from[1]) * s.dz;
    const u = Math.min(s.l, Math.max(d, 0));
    const distance = Math.hypot(
      s.from[0] + u * s.dx - p.x,
      s.from[1] + u * s.dz - p.z,
    );
    if (distance < 245) nearby.push({ s, d, distance });
  }
  nearby.sort((a, b) => a.distance - b.distance);
  if (!nearby.length) return true;
  let budget = 9,
    cars = 0;
  for (const a of actors) {
    const traffic = a.type === "traffic";
    const law = a.regional || a.type === "officer";
    if (
      (a.siren && !a.regional) ||
      (!traffic && a.type !== "npc" && !law) ||
      a.timer ||
      a.flee
    )
      continue;
    if (traffic && !law && ++cars > 10) continue;
    if (
      a.m.position.distanceToSquared(p) <
        (a.regional ? 185 : law ? 112 : traffic?225:155) ** 2 &&
      !(
        a.regional &&
        a.index === a.path.length - 1 &&
        a.cruise === 0 &&
        !a.m.visible
      )
    )
      continue;
    const n = ++sequence;
    const { s, d } =
      nearby[
        (n + Math.floor(sequence / 5)) %
          Math.min(law ? 6 : sight?.driving?100:traffic ? 20 : 12, nearby.length)
      ];
    if (
      law &&
      Math.hypot(
        p.x - (s.from[0] + s.dx * Math.max(0, Math.min(s.l, d))),
        p.z - (s.from[1] + s.dz * Math.max(0, Math.min(s.l, d))),
      ) > 50
    )
      continue;
    const express = s.name === "Coastal Expressway";
    if (
      !traffic &&
      (express || s.name === "Airport Link" || s.name === "World Express")
    )
      continue;
    // A local sidewalk can cut straight across the added airport corridor.
    // Reject the whole walking segment, including both offset endpoints.
    if (
      !traffic &&
      metros.some(
        (c) =>
          Math.min(s.from[1], s.to[1]) < -1560 &&
          Math.max(s.from[1], s.to[1]) > c.z + 750 &&
          Math.min(s.from[0], s.to[0]) <= c.x + 12 + s.width / 2 &&
          Math.max(s.from[0], s.to[0]) >= c.x - 12 - s.width / 2,
      )
    )
      continue;
    const lane = express
      ? a.supercar
        ? 7.9
        : 12.9
      : s.name === "Airport Link"
        ? 6.6
        : 1.68;
    const along = Math.min(
      s.l - Math.min(7, s.l * 0.25),
      Math.max(
        Math.min(7, s.l * 0.25),
        d +
          (n % 2 ? -1 : 1) *
            (law
              ? traffic
                ? 28 + (n % 6)
                : 10 + (n % 4) * 5
              : traffic
                ? 36 + (n % 4) * 12
                : 10 + ((n * 17) % 41)),
      ),
    );
    const [x, z] = point(s, along, traffic ? lane : s.width * 0.5 + 1.95);
    if (
      !spawnClear(p,x,z,sight) || (traffic && Math.hypot(x - p.x, z - p.z) < (a.regional ? 10 : 24)) ||
      actors.some(
        (b) =>
          b !== a &&
          Math.hypot(x - b.m.position.x, z - b.m.position.z) <
            (traffic ? (a.regional ? 6 : 10) : 1.6),
      )
    )
      continue;
    if (law) {
      a.repath = 0;
      a.returning = false;
      a.goal = null;
    }
    if (traffic || law) {
      if (!a.homeStreet)
        a.homeStreet = {
          path: a.path,
          index: a.index,
          x: a.m.position.x,
          z: a.m.position.z,
          yaw: a.m.rotation.y,
        };
    }
    if (traffic) {
      a.express = 0;
      a.path = route(s, lane);
      a.index = 0;
      a.cruise = a.speed;
    } else {
      a.path = [
        point(s, 7, s.width * 0.5 + 1.95),
        point(s, s.l - 7, s.width * 0.5 + 1.95),
      ];
      a.index = 1;
    }
    place(a, x, z, Math.atan2(-s.dx, -s.dz));
    if (!--budget) break;
  }
  return true;
}

// Street traffic stays west of the runways. Recycle the existing crowd
// pool between terminals instead of allocating five more sets of rigs.
for (const [name, x, z] of hubs) {
  const route = [
    [0, 0],
    [-100, 0],
    [-320, 0],
    [-320, -120],
    [-320, -420],
    [-100, -420],
    [0, -420],
    [0, -120],
    [0, 0],
  ];
  const cross = [
    [-100, 0],
    [-100, -120],
    [-100, -420],
  ];
  const drive = [
    [-320, -120],
    [-100, -120],
    [0, -120],
  ];
  streetsForActors(
    [route, cross, drive].map((line) => [
      name + " Boulevard",
      16,
      line.map(([u, v]) => [x + u, z + v]),
    ]),
  );
}
