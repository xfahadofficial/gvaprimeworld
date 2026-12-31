// Static road atlas + bounded neighbourhood cache. Geometry loads relative to
// the player, never relative to the visible map cursor.
import { venues } from "./venues.js";
import { T } from "../core.js";
import { wallMaps } from "../rendering/surfaces.js";
import { quality } from "../quality.js";
import { metros } from "./hubs.js";

export const regionStops = [];
const size = 400,
  active = new Map(),
  pending = new Map();
let queue = [],
  generation = "",
  inFlight = 0;
const root = (c) => "/terrain/regions/" + c.id + "/";
async function decode(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error(url + " " + r.status);
  return new Response(
    r.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
export const regionReady = Promise.all(
  metros.map(async (c) => {
    const r = await fetch(root(c) + "index.json");
    if (!r.ok) throw Error("Missing regional map " + c.name);
    const data = await r.json();
    if (data.bounds.join() != c.bounds.join())
      throw Error("Map origin mismatch " + c.name);
    c.keys = data.tiles;
    if (c.id !== "paris") {
      const coast = await (await fetch(root(c) + "coast.json")).json();
      c.land = coast.land;
      c.sea = new Path2D();
      for (const ring of coast.water) {
        for (const [i, [x, z]] of ring.entries())
          c.sea[i ? "lineTo" : "moveTo"](x + c.x, z + c.z);
        c.sea.closePath();
      }
    }
    c.stops = Object.entries(data.places).map(
      ([label, [, a, b, yaw, street]]) => ({
        label,
        name: c.name,
        street,
        start: { x: c.x + a, z: c.z + b, y: 0, yaw },
      }),
    );

    if (c.id === "tokyo")
      c.stops.push({
        name: c.name,
        label: "Tokyo Tower",
        street: "Tokyo Tower Street",
        start: { x: c.x + 4134, z: c.z + 86, y: 0, yaw: 1.04 },
      });
    const paths = await decode(root(c) + "roads.gz");
    c.atlas = new Path2D();
    for (const line of paths) {
      c.atlas.moveTo(c.x + line[0], c.z + line[1]);
      for (let i = 2; i < line.length; i += 2)
        c.atlas.lineTo(c.x + line[i], c.z + line[i + 1]);
    }
  }),
);

regionReady.then(() => regionStops.push(...metros.flatMap((c) => c.stops)));
export function districtLabel(c, p) {
  for (const v of venues)
    if (v.id === c.id && Math.hypot(p.x - v.x, p.z - v.z) < 10) return v.label;
  let label = c.label,
    best = Math.hypot(p.x - c.x, p.z - c.z);
  for (const stop of c.stops) {
    const d = Math.hypot(p.x - stop.start.x, p.z - stop.start.z);
    if (d < best) {
      best = d;
      label = stop.label;
    }
  }
  return label;
}

// Preserve the central triangulated river and park mesh. Permanent ground
// triangles per survey keep wheels supported even during disk reads.
export function outskirts(c, ground) {
  const [w, n, e, s] = c.bounds;
  const mat = new T.MeshStandardMaterial({
    ...wallMaps,
    color: c.id === "dubai" ? 0xb7a283 : c.id === "tokyo" ? 0x89898c : 0xc2b8a8,
    roughness: 1,
  });
  if (c.land) {
    ground(
      c.land.map(([x, z]) => [c.x + x, c.z + z]),
      mat,
    );
    c.land = null;
    return;
  }
  const vertices = [];
  for (let i = w; i < e; i += 400)
    for (let j = n; j < s; j += 400) {
      if (i >= -800 && i < 800 && j >= -800 && j < 800) continue;
      const x = c.x + i,
        z = c.z + j;
      vertices.push(
        [x, z],
        [x, z + 400],
        [x + 400, z + 400],
        [x, z],
        [x + 400, z + 400],
        [x + 400, z],
      );
    }
  ground(vertices, mat);
}

// Keep the 400 m files for I/O. Partition dense payloads into 100 m
// groups so a single Tokyo tile cannot monopolise a physics update.
const resident = new Map();
function partition(item, rows) {
  const groups = new Map(),
    step = rows.length > 600 ? 100 : 200;
  for (const row of rows) {
    const x = row[0] > 0 ? (row[2] + row[4]) * 0.5 : row[1][0][0];
    const z = row[0] > 0 ? (row[3] + row[5]) * 0.5 : row[1][0][1];
    const i = Math.floor(x / step),
      j = Math.floor(z / step),
      key = item.key + ":" + i + ":" + j;
    if (!groups.has(key))
      groups.set(key, {
        key,
        c: item.c,
        x: item.c.x + (i + 0.5) * step,
        z: item.c.z + (j + 0.5) * step,
        r: step * 0.5,
        rows: [],
      });
    groups.get(key).rows.push(row);
  }
  return groups;
}
function load() {
  while (inFlight < 3 && queue.length) {
    const item = queue.shift();
    if (item.cancelled) continue;
    inFlight++;
    decode(root(item.c) + item.tile + ".gz")
      .then((rows) => {
        if (item.cancelled) return;
        resident.set(item.key, partition(item, rows));
        pending.delete(item.key);
      })
      .catch((err) => {
        console.warn(err);
        pending.delete(item.key);
        generation = "";
      })
      .finally(() => {
        inFlight--;
        load();
      });
  }
}
export function streamRegion(p, build) {
  const next =
    quality.level + ":" + Math.floor(p.x / 60) + ":" + Math.floor(p.z / 60);
  if (next !== generation) {
    generation = next;
    const wanted = new Set();
    for (const c of metros) {
      const u = (p.x - c.x) / size,
        v = (p.z - c.z) / size;
      for (let i = Math.floor(u) - 2; i <= Math.floor(u) + 2; i++)
        for (let j = Math.floor(v) - 2; j <= Math.floor(v) + 2; j++) {
          const tile = i + "_" + j,
            key = c.id + tile;
          if (!c.keys?.[tile]) continue;
          const dist =
            Math.hypot(
              Math.max(0, Math.abs(i + 0.5 - u) - 0.5),
              Math.max(0, Math.abs(j + 0.5 - v) - 0.5),
            ) * size;
          if (dist > (quality.level >= 2 ? 440 : 315)) continue;
          wanted.add(key);
          if (resident.has(key)) continue;
          if (!pending.has(key)) {
            const item = { key, c, tile };
            pending.set(key, item);
            queue.push(item);
          }
          pending.get(key).dist = dist;
        }
    }
    for (const [key, item] of pending)
      if (!wanted.has(key)) {
        item.cancelled = true;
        pending.delete(key);
      }
    for (const key of resident.keys())
      if (!wanted.has(key)) resident.delete(key);
    for (const [key, tile] of active) {
      if (Math.hypot(tile.x - p.x, tile.z - p.z) > tile.r * 1.42 + 530) {
        tile.release();
        active.delete(key);
      }
    }
    queue.sort((a, b) => a.dist - b.dist);
    load();
  }
  // Near geometry wins over distant decoration after a teleport. Keep
  // collision and visuals in the same transaction, and release with hysteresis.
  const radius = quality.level >= 2 ? 455 : 315;
  for (let pass = 0; pass < 4; pass++) {
    let nearest = Infinity,
      item;
    for (const cells of resident.values())
      for (const q of cells.values()) {
        if (active.has(q.key)) continue;
        const dx = Math.max(0, Math.abs(q.x - p.x) - q.r);
        const dz = Math.max(0, Math.abs(q.z - p.z) - q.r);
        const d = dx * dx + dz * dz;
        if (d < nearest) {
          nearest = d;
          item = q;
        }
      }
    if (!item || nearest > radius * radius || (pass > 0 && nearest > 55 * 55))
      break;
    const t = build(item.c, item.rows);
    t.x = item.x;
    t.z = item.z;
    t.r = item.r;
    active.set(item.key, t);
  }
}
export function drawRegions(ctx, p, zoom) {
  ctx.save();
  for (const c of metros) {
    const [w, n, e, s] = c.bounds;
    ctx.fillStyle = "#495955";
    ctx.fillRect(c.x + w, c.z + n, e - w, s - n);
    if (c.sea) {
      ctx.fillStyle = "#0a3243";
      ctx.fill(c.sea, "evenodd");
    }
    if (!p && c.atlas) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(c.x + w, c.z + n, e - w, s - n);
      ctx.clip();
      ctx.strokeStyle = "#97aba9";
      ctx.lineWidth = zoom < 3 ? 46 : 13;
      ctx.stroke(c.atlas);
      ctx.restore();
    }
    ctx.fillStyle = "#ffc471";
    ctx.fillRect(c.x - 8, c.z + 800, 16, s - 800);
  }
  if (p || zoom > 8) {
    ctx.strokeStyle = "#c2cdcd";
    ctx.lineWidth = 7;
    for (const t of active.values()) ctx.stroke(t.paths);
  }
  ctx.restore();
}
