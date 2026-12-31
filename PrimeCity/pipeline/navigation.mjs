// Assemble the navigation graph from the same roads as the render meshes.
// Run from PrimeCity after updating the OSM regions or highway geometry.
import fs from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { raceRoute, rampX } from "../terrain/route.js";
import { hubs, metros, highwayZ } from "../terrain/hubs.js";
import { bends, ramps, straightLinks } from "../terrain/bends.js";
import { bend } from "../terrain/atlas.js";
const read = (f) => JSON.parse(fs.readFileSync("terrain/" + f + ".json"));
const ids = new Map(),
  coords = [],
  edges = [],
  groups = [],
  buckets = new Map();
const key = (x, z) => x * 100000 + z;
function add(x, z) {
  x = Math.round(x);
  z = Math.round(z);
  const k = key(x, z);
  let i = ids.get(k);
  if (i === undefined) {
    i = groups.length;
    groups.push(i);
    coords.push(x, z);
    ids.set(k, i);
  }
  return i;
}
function root(i) {
  while (groups[i] !== i) {
    groups[i] = groups[groups[i]];
    i = groups[i];
  }
  return i;
}
function connect(a, b) {
  if (a === b) return;
  edges.push(a, b);
  const u = root(a),
    v = root(b);
  if (u !== v) groups[Math.max(u, v)] = Math.min(u, v);
}
function xy(i) {
  return [coords[2 * i], coords[2 * i + 1]];
}
function nearest(x, z, r = 4, exclude = -1) {
  let best = r * r,
    id = -1;
  for (let a = Math.floor((x - r) / 12); a <= Math.floor((x + r) / 12); a++)
    for (let b = Math.floor((z - r) / 12); b <= Math.floor((z + r) / 12); b++)
      for (const i of buckets.get(key(a, b)) || []) {
        const d = (coords[2 * i] - x) ** 2 + (coords[2 * i + 1] - z) ** 2;
        if (d < best && i !== exclude) {
          best = d;
          id = i;
        }
      }
  return id;
}
function line(points, step = 6, reach = 4) {
  const newNodes = [];
  let prev;
  function node(x, z) {
    const i = add(x, z);
    if (i === prev) return;
    const j = nearest(x, z, reach, i);
    if (j >= 0) connect(i, j);
    if (prev !== undefined) connect(prev, i);
    newNodes.push(i);
    prev = i;
  }
  node(...points[0]);
  for (let j = 1; j < points.length; j++) {
    const [x, z] = points[j - 1],
      [u, v] = points[j],
      n = Math.ceil(Math.hypot(u - x, v - z) / step);
    for (let i = 1; i <= n; i++)
      node(x + ((u - x) * i) / n, z + ((v - z) * i) / n);
  }
  for (const i of newNodes) {
    const [x, z] = xy(i),
      k = key(Math.floor(x / 12), Math.floor(z / 12));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(i);
  }
}
for (let x = -216; x <= 108; x += 108)
  line([
    [x, -540],
    [x, 540],
  ]);
for (let z = -540; z <= 540; z += 108)
  line([
    [-216, z],
    [108, z],
  ]);
line(raceRoute.map(({ x, z }) => [x, z]));
for (const s of [-1, 1])
  line(
    Array.from({ length: 50 }, (_, i) => [
      rampX(315 + 5 * i),
      s * (315 + 5 * i),
    ]),
  );
line([
  [-216, 0],
  ...Array.from({ length: 87 }, (_, i) => [-320 - i * 8, bend(-320 - i * 8)]),
]);
line([
  [108, -216],
  [800, -216],
]);
line([
  [801, -211],
  [800, -216],
  [800, -226],
]);
line([
  [108, 216],
  [262, 216],
  [262, 104],
]);
line([
  [592, -405],
  [592, -216],
]);
for (const [x, z, w, d] of straightLinks) {
  const a = w > d ? w / 2 : 0,
    b = d > w ? d / 2 : 0;
  line(
    [
      [x - a, z - b],
      [x + a, z + b],
    ],
    6,
    8,
  );
}
for (const curve of bends) line(curve);
for (const [x, z] of [[3330, 0], ...metros.map((c) => [c.x, 0])])
  line([
    [x, z],
    [x, z - 35],
  ]);
for (const [name, x, z] of hubs) {
  for (const dz of [0, -120, -420])
    line([
      [x - 397, z + dz],
      [x, z + dz],
    ]);
  for (const dx of [0, -100, -320])
    line([
      [x + dx, z - 540],
      [x + dx, z + 420],
    ]);
}
for (const c of metros) {
  line(
    [
      [c.x, c.z + 800],
      [c.x, highwayZ],
    ],
    6,
    6,
  );
}
for (const ramp of ramps) {
  const ends = [ramp[0], ramp.at(-1)].map(([x, z]) => nearest(x, z, 16));
  if (ends.every((i) => i >= 0))
    line([xy(ends[0]), ...ramp, xy(ends[1])], 7, 0);
}
for (const { id, x, z } of [{ id: "south-beach", x: 0, z: 0 }, ...metros]) {
  for (const [name, width, points] of read(id).roads) {
    line(
      points.map(([a, b]) => [x + a, z + b]),
      6,
      4.4,
    );
  }
}
const origin = add(0, 0);

for (const c of metros) {
  const dir = "regions/" + c.id + "/";
  for (const k of Object.keys(read(dir + "index").tiles)) {
    const rows = JSON.parse(
      gunzipSync(fs.readFileSync("terrain/" + dir + k + ".gz")),
    );
    for (const [width, , a, b, u, v] of rows) {
      if (width < 7) continue;
      const x = c.x + a,
        z = c.z + b,
        X = c.x + u,
        Z = c.z + v;
      const i = add(x, z),
        j = add(X, Z);
      connect(i, j);
      if (
        (a * u <= 0 && b >= 800) ||
        (b + c.z - highwayZ) * (v + c.z - highwayZ) <= 0
      ) {
        const p =
          b >= 800 && a * u <= 0
            ? [c.x, z + ((Z - z) * (c.x - x)) / (X - x || 1)]
            : [x + ((X - x) * (highwayZ - z)) / (Z - z || 1), highwayZ];
        const near = nearest(...p, 6);
        if (near >= 0) {
          connect(i, near);
          connect(j, near);
        }
      }
      for (const [q, r, t] of [
        [a, b, i],
        [u, v, j],
      ]) {
        if (
          Math.max(Math.abs(q), Math.abs(r)) < 880 ||
          (Math.abs(q) < 12 && r > 800)
        ) {
          const near = nearest(c.x + q, c.z + r, 5);
          if (near >= 0) connect(near, t);
        }
      }
    }
  }
  console.log(c.id, groups.length, root(origin) === root(add(c.x, highwayZ)));
}
const accepted = root(origin);
const good = groups.map((_, i) => i).filter((i) => root(i) === accepted);
const spatial = (i) =>
  key(Math.floor(coords[2 * i] / 100), Math.floor(coords[2 * i + 1] / 100));
good.sort((a, b) => spatial(a) - spatial(b));
const count = good.length,
  index = new Int32Array(groups.length).fill(-1);
good.forEach((id, i) => (index[id] = i));
const offsets = new Uint32Array(count + 1);
for (const id of edges) if (index[id] >= 0) offsets[index[id] + 1]++;
for (let i = 0; i < count; i++) offsets[i + 1] += offsets[i];
const data = new Int32Array(2 + 3 * count + offsets[count]);
data[0] = count;
data.set(offsets, 1 + 2 * count);
for (const [i, id] of good.entries()) data.set(xy(id), 1 + 2 * i);
for (let i = 0; i < edges.length; i += 2) {
  const a = index[edges[i]],
    b = index[edges[i + 1]];
  if (a < 0) continue;
  data[2 + 3 * count + offsets[a]++] = b;
  data[2 + 3 * count + offsets[b]++] = a;
}
const packed = gzipSync(data, { level: 3 });
fs.writeFileSync("terrain/navigation.gz", packed);
console.log(count, "reachable nodes", packed.length, "bytes");
