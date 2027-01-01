import { planEntry, vestibule } from "./entryways.js";
import { flatLand } from "./footing.js";
import { blocksHighway } from "./intersections.js";
import { kerbs } from "./kerbs.js";
import { frontage } from "../rendering/frontages.js";
import { venues, furnish, venueVisibility } from "./venues.js";
import {
  regionReady,
  streamRegion,
  drawRegions,
  outskirts,
} from "./regions.js";
export { regionStops, regionReady, districtLabel } from "./regions.js";
import { streetLife } from "./streetscape.js";
import { metros, hubs } from "./hubs.js";
import { occupiesAirfield } from "./airfield.js";
import { cityDetails } from "./landmarks.js";
import { distantPalm } from "../streets.js";
import { streetsForActors } from "./coastalLife.js";
import { T, V, R, world, scene } from "../core.js";
import { sim, streetFaces } from "../physics/world.js";
import { quality } from "../quality.js";
import { asphaltMaps, wallMaps, beachFacade } from "../rendering/surfaces.js";
import { batch, board } from "./highway.js";

// Projected centre lines and footprints are baked by pipeline/district.py.
// +X = east. The mainland connector joins the two legs of MacArthur Causeway.
// Stage in the northbound lane, clear of opposing traffic.
export const beachStart = { x: 2367.93, z: -354.35, y: 0, yaw: -0.205 };
export const district = { roads: 0, buildings: 0 };
const tiles = new Map(),
  chunkSize = 245;
const landPath = new Path2D(),
  roadPath = new Path2D(),
  majorPath = new Path2D(),
  footprints = new Path2D();
const colors = [
  0xe8ceaf, 0xf7e7d7, 0x9cc2bb, 0xf0aca1, 0xdef0eb, 0xbacdda, 0xffefcf,
  0xe6ad83,
];
const color = new T.Color();
let streamingTile;
function bucket(x, z) {
  if (streamingTile) return streamingTile;
  const key = Math.floor(x / chunkSize) + ":" + Math.floor(z / chunkSize);
  if (!tiles.has(key))
    tiles.set(key, {
      walls: buffer(),
      road: buffer(),
      trim: buffer(),
      palms: [],
      objects: [],
      paths: new Path2D(),
    });
  return tiles.get(key);
}
function buffer() {
  return { positions: [], uv: [], colors: [] };
}
function vertex(g, x, y, z, u, v) {
  g.positions.push(x, y, z);
  g.uv.push(u, v);
  g.colors.push(color.r, color.g, color.b);
}
function build(g, material, cast = false) {
  if (!g.positions.length) return;
  const geo = new T.BufferGeometry();
  for (const [name, data, n] of [
    ["position", g.positions, 3],
    ["uv", g.uv, 2],
    ["color", g.colors, 3],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, n));
  if (g.profile)
    geo.setAttribute("profile", new T.Float32BufferAttribute(g.profile, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const m = new T.Mesh(geo, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  scene.add(m);
  return m;
}
function rigid(vertices, walls = false) {
  const p = new Float32Array(vertices),
    idx = Uint32Array.from({ length: p.length / 3 }, (_, i) => i);
  const collider = world.createCollider(R.ColliderDesc.trimesh(p, idx));
  const body = sim.mesh(walls ? streetFaces(p) : p);
  return { body, collider };
}
function line(path, pts) {
  path.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) path.lineTo(...pts[i]);
}
let zone = "";
const palettes = {
  paris: [0xefdfbb, 0xfff1cf, 0xdfcda9, 0xe5d4c0],
  dubai: [0x8ebac9, 0x9ac9cf, 0xfce1b5, 0x8d9fb8],
  tokyo: [0x90969f, 0xc7bbbb, 0xa5bec5, 0xe2e1d7],
};
const waterPath = new Path2D();
function building([levels, pts, height, venue], i) {
  const [x, z] = pts[0],
    tile = bucket(x, z),
    g = tile.walls,
    h = height ?? levels * 3.35 + 0.5;
  const choices = palettes[zone] || colors;
  color.set(choices[(i * 13 + levels) % choices.length]);
  if (!zone) {
    line(footprints, pts);
    footprints.closePath();
  }
  const style = (Math.abs(Math.round(x * 19 + z * 31)) + levels) % 8;
  const first = g.positions.length / 3;
  const roof =
    zone &&
    levels >= 4 &&
    pts.length <= 24 &&
    (zone === "paris" || style % 3 !== 0);
  const shrink = zone === "paris" ? 0.85 : zone === "dubai" ? 0.89 : 0.78;
  let upper = pts;
  if (roof) {
    let mx = 0,
      mz = 0;
    for (const [a, b] of pts) {
      mx += a / pts.length;
      mz += b / pts.length;
    }
    upper = pts.map(([a, b]) => [
      mx + (a - mx) * shrink,
      mz + (b - mz) * shrink,
    ]);
  }
  const step = roof ? h - Math.min(3.2, h / levels) : h;
  const count = roof ? levels - 1 : levels;
  const entry = venue ? null : planEntry(pts, step);
  for (let j = 0; j < pts.length; j++) {
    const k = (j + 1) % pts.length,
      [a, b] = pts[j],
      [c, d] = pts[k],
      len = Math.hypot(c - a, d - b);
    const span = Math.max(
      1,
      Math.round(len / (zone ? [2.6, 3.3, 3.8, 3.1][style % 4] : 3.35)),
    );
    const left = (i * 7) % 33;
    function panel(from, to, bottom) {
      const u = left + span * from,
        v = left + span * to;
      const ax = a + (c - a) * from,
        az = b + (d - b) * from,
        cx = a + (c - a) * to,
        cz = b + (d - b) * to;
      const base = (bottom * count) / step;
      vertex(g, ax, bottom, az, u, base);
      vertex(g, ax, step, az, u, count);
      vertex(g, cx, step, cz, v, count);
      vertex(g, ax, bottom, az, u, base);
      vertex(g, cx, step, cz, v, count);
      vertex(g, cx, bottom, cz, v, base);
    }
    if (entry?.edge === j) {
      const { half } = entry;
      panel(0, 0.5 - half, 0);
      panel(0.5 - half, 0.5 + half, 2.65);
      panel(0.5 + half, 1, 0);
      vestibule(g, entry, vertex, color);
    } else if (venue?.edge === j) {
      const half = 0.86 / len;
      panel(0, 0.5 - half, 0);
      panel(0.5 - half, 0.5 + half, 3);
      panel(0.5 + half, 1, 0);
    } else panel(0, 1, 0);
    if (roof) {
      const [u, v] = upper[j],
        [r, t] = upper[k];
      vertex(g, a, step, b, left, count);
      vertex(g, u, h, v, left, levels);
      vertex(g, r, h, t, left + span, levels);
      vertex(g, a, step, b, left, count);
      vertex(g, r, h, t, left + span, levels);
      vertex(g, c, step, d, left + span, count);
    }
  }
  pts = upper;
  color.set(zone === "paris" ? 0x53596a : 0x968e80);
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(
    pts.map((v) => new T.Vector2(...v)),
    [],
  )) {
    for (const k of [a, c, b])
      vertex(g, pts[k][0], h, pts[k][1], pts[k][0] / 8, -1000 + pts[k][1] / 8);
  }
  if (zone) {
    g.profile ??= [];
    for (let k = first; k < g.positions.length / 3; k++)
      g.profile.push(style, levels);
  }
}
function street([name, width, pts], i, clear) {
  const major = width >= 9;
  if (!streamingTile) line(major ? majorPath : roadPath, pts);
  for (let j = 1; j < pts.length; j++) {
    const [x, z] = pts[j - 1],
      [a, b] = pts[j],
      dx = a - x,
      dz = b - z,
      l = Math.hypot(dx, dz);
    if (l < 0.05) continue;
    const tile = bucket((x + a) / 2, (z + b) / 2);
    line(tile.paths, [pts[j - 1], pts[j]]);
    const nx = -dz / l,
      nz = dx / l;
    function strip(g, w, offset, start, end, height, tint) {
      color.set(tint);
      for (const [u, v] of [
        [start, -w],
        [start, w],
        [end, w],
        [start, -w],
        [end, w],
        [end, -w],
      ]) {
        const px = x + (dx / l) * u + nx * (offset + v),
          pz = z + (dz / l) * u + nz * (offset + v);
        vertex(g, px, height, pz, px / 320, pz / 864);
      }
    }
    strip(tile.road, width / 2 + 1.6, 0, -2, l + 2, 0.012, 0xe6d8c4);
    strip(tile.road, width / 2, 0, -0.62, l + 0.62, 0.036, 0x99999e);
    if (
      !zone &&
      l > 33 &&
      (/OCEAN DR|COLLINS AVE|WASHINGTON AVE|MERIDIAN AVE|LINCOLN RD|ALTON RD/.test(
        name,
      ) ||
        i % 5 === 0)
    ) {
      for (let k = 13; k < l - 10; k += 21)
        for (const side of [-1, 1]) {
          const along = k + (side > 0 ? 2 : 0),
            sidewalk = (width / 2 + 0.89) * side;
          const location = [
            x + (dx / l) * along + nx * sidewalk,
            z + (dz / l) * along + nz * sidewalk,
          ];
          if (!clear.reserve(...location)) continue;
          tile.palms.push(location);
          strip(
            tile.trim,
            0.52,
            sidewalk,
            along - 0.57,
            along + 0.57,
            0.062,
            0x526743,
          );
        }
    }
    if (l < 15) continue;
    const edge = width * 0.5 - 0.26;
    for (const sign of [-1, 1])
      strip(tile.trim, 0.072, edge * sign, 5, l - 5, 0.057, 0xf9f6ee);
    if (major) {
      for (const sign of [-1, 1])
        strip(tile.trim, 0.069, 0.135 * sign, 6, l - 6, 0.057, 0xeeb042);
      if (l > 48 && j === 1) {
        for (let t = -edge + 0.25; t < edge; t += 0.91)
          strip(tile.trim, 0.24, t, 6, 8.4, 0.064, 0xeee8db);
      }
    } else if (!/ CT| ALY/.test(name)) {
      for (let d = 6; d < l - 8; d += 8)
        strip(tile.trim, 0.065, 0, d, d + 3, 0.057, 0xefe7c4);
    }
  }
}
// Keep physical geometry static so crossing a block never builds a collider.
function assemble(data) {
  const ground = buffer();
  color.setHex(
    zone === "paris" ? 0xcac3b4 : zone === "tokyo" ? 0x989799 : 0xb4a987,
  );
  for (const [x, z] of data.land) vertex(ground, x, 0, z, x * 0.24, z * 0.24);
  for (const ring of data.coast) {
    line(landPath, ring);
    landPath.closePath();
  }
  flatLand.add(rigid(ground.positions).collider.handle);
  color.setHex(0x71954e);
  for (const [x, z] of data.park || [])
    vertex(ground, x, 0.009, z, x * 0.15, z * 0.15);
  build(
    ground,
    new T.MeshStandardMaterial({
      ...wallMaps,
      vertexColors: true,
      roughness: 1,
      normalScale: new T.Vector2(0.16, 0.16),
    }),
  );
  streetsForActors(data.roads);
  if (zone) {
    for (const [levels, pts, h, venue] of data.buildings) {
      const [x, z] = pts[0],
        tile = bucket(x, z);
      tile.zone = zone;
      // The first vertex can be hundreds of metres from a doorway.
      // Track the full footprint for culling and priority collision loads.
      const bounds = (tile.bounds ??= new T.Box2());
      for (const [u, v] of pts) {
        bounds.min.x = Math.min(bounds.min.x, u);
        bounds.min.y = Math.min(bounds.min.y, v);
        bounds.max.x = Math.max(bounds.max.x, u);
        bounds.max.y = Math.max(bounds.max.y, v);
      }
      (tile.lots ??= []).push([levels, pts, h, venue]);
      line(footprints, pts);
      footprints.closePath();
    }
  } else data.buildings.forEach(building);
  const clear = zone ? null : kerbs(data.roads, data.buildings);
  data.roads.forEach((road, i) => street(road, i, clear));
  if (clear?.vertices.length) rigid(clear.vertices);
  const facades = zone ? frontage(zone) : beachFacade(),
    roads = new T.MeshStandardMaterial({
      ...asphaltMaps,
      vertexColors: true,
      roughness: 0.84,
      normalScale: new T.Vector2(0.42, 0.42),
    }),
    paint = new T.MeshBasicMaterial({ vertexColors: true });
  const treeMat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  const tmp = new T.Object3D();
  let staticWalls = [];
  for (const tile of tiles.values()) {
    if (!tile.walls) continue;
    if (tile.palms.length) {
      const trees = new T.InstancedMesh(
        distantPalm,
        treeMat,
        tile.palms.length,
      );
      tile.palms.forEach(([x, z], i) => {
        tmp.position.set(x, 0.03, z);
        tmp.scale.setScalar(0.9 + 0.18 * Math.sin(x + z));
        tmp.rotation.y = x * 12;
        tmp.updateMatrix();
        trees.setMatrixAt(i, tmp.matrix);
      });
      trees.computeBoundingSphere();
      trees.castShadow = !quality.level ? false : true;
      trees.receiveShadow = true;
      scene.add(trees);
      tile.objects.push(trees);
    }
    delete tile.palms;
    if (staticWalls.length > 90000) {
      rigid(staticWalls, true);
      staticWalls = [];
    }
    if (tile.lots) tile.facade = facades;
    for (const [key, mat] of [
      ["walls", facades],
      ["road", roads],
      ["trim", paint],
    ]) {
      const g = tile[key];
      if (key === "walls") for (const v of g.positions) staticWalls.push(v);
      const m = build(g, mat, key === "walls");
      if (m) tile.objects.push(m);
      delete tile[key];
    }
  }
  if (staticWalls.length) rigid(staticWalls, true);
  if (!zone)
    Object.assign(district, {
      buildings: data.buildings.length,
      roads: data.roads.length,
    });
}
function connector() {
  const { box, finish } = batch();
  // Broad navigable span, a level run in the centre and eased approaches.
  const deck = buffer();
  const rise = (x) => {
    const t = Math.max(0, Math.min(1, (x - 125) / 160, (800 - x) / 160));
    return 10 * t * t * (3 - 2 * t);
  };
  for (let x = 125; x < 800; x += 9) {
    const h = rise(x),
      dh = rise(x + 9) - h,
      a = Math.atan2(dh, 9),
      mid = h + dh / 2;
    color.setHex(0xa2a2ac);
    for (const [u, v] of [
      [0, -11],
      [0, 11],
      [9, 11],
      [0, -11],
      [9, 11],
      [9, -11],
    ]) {
      vertex(deck, x + u, rise(x + u) + 0.02, -216 + v, (x + u) / 320, v / 864);
    }
    box(
      x + 4.5,
      mid - 0.32,
      -216,
      Math.hypot(9, dh) + 0.06,
      0.64,
      22,
      0x46434a,
      0,
      false,
      a,
      true,
    );
    for (const side of [-1, 1]) {
      // Leave the north rail open over the graded Prime airport approach.
      const apron = side === -1 && x >= 548 && x < 638;
      if (!apron)
        box(
          x + 4.5,
          mid + 0.44,
          -216 + 10.86 * side,
          9.13,
          0.86,
          0.32,
          0xafb0b3,
          0,
          false,
          a,
          true,
        );
      box(
        x + 4.5,
        mid + 0.045,
        -216 + 0.17 * side,
        9.1,
        0.045,
        0.13,
        0xfcc955,
        0,
        true,
        a,
      );
      box(
        x + 4.5,
        mid + 0.045,
        -216 + 5 * side,
        4,
        0.042,
        0.15,
        0xf3e2d3,
        0,
        true,
        a,
      );
      if (!apron && (x - 125) % 45 === 0) {
        box(x, h + 4, -216 + side * 10.85, 0.16, 8, 0.16, 0x596173);
        box(x, h + 8, -216 + side * 9.65, 0.45, 0.18, 2.65, 0xffebb4, 0, true);
        box(
          x,
          h / 2 - 2,
          -216 + side * 8,
          2.4,
          h + 3,
          2.6,
          0x7f8087,
          0,
          false,
          0,
          true,
        );
      }
    }
  }
  build(
    deck,
    new T.MeshStandardMaterial({
      ...asphaltMaps,
      vertexColors: true,
      roughness: 0.78,
      normalScale: new T.Vector2(0.4, 0.4),
    }),
  );
  for (const x of [300, 654]) {
    for (const side of [-1, 1])
      box(x, 14, -216 + side * 10.77, 0.38, 9, 0.38, 0x5f707c);
    box(x, 18, -216, 0.45, 0.44, 22, 0x536374);
    board(
      "SOUTH BEACH",
      "↑   MACARTHUR   /   5 ST",
      x - 0.3,
      17.4,
      -216,
      -Math.PI / 2,
      16,
      3,
    );
  }
  finish();
}
const backlog = [];
function mountBlock(t) {
  zone = t.zone;
  t.walls = buffer();
  t.lots.forEach(building);
  const wall = build(t.walls, t.facade, true);
  t.block = { ...rigid(t.walls.positions, true), wall };
  t.objects.push(wall);
  delete t.walls;
  zone = "";
}
let lastX = Infinity,
  lastZ = Infinity,
  level = -1;
export function beachVisibility(p) {
  venueVisibility(p);
  streamRegion(p, buildRegion);
  if (
    Math.abs(p.x - lastX) + Math.abs(p.z - lastZ) < 32 &&
    level === quality.level
  ) {
    // Build distant blocks incrementally instead of stalling a turn or spawn.
    if (backlog.length) mountBlock(backlog.pop());
    return;
  }
  backlog.length = 0;
  lastX = p.x;
  lastZ = p.z;
  level = quality.level;
  const range = [270, 335, 425, 540][level];
  for (const t of tiles.values()) {
    if (t.lots) {
      const { min, max } = t.bounds;
      const distance = Math.hypot(
        Math.max(min.x - p.x, 0, p.x - max.x),
        Math.max(min.y - p.z, 0, p.z - max.y),
      );
      t.priority = distance;
      if (!t.block && distance <= range + 45) {
        if (distance < 105) mountBlock(t);
        else backlog.push(t);
      } else if (distance > range + 210 && t.block) {
        const { wall, body, collider } = t.block;
        world.removeCollider(collider, true);
        sim.remove(body);
        t.objects.pop();
        wall.removeFromParent();
        wall.geometry.dispose();
        t.block = null;
      }
    }
    for (const m of t.objects) {
      const b = m.boundingSphere || m.geometry.boundingSphere;
      m.visible =
        b.center.distanceToSquared(p) <
        ((m.isInstancedMesh ? range * 0.42 : range) + b.radius) ** 2;
    }
  }
  backlog.sort((a, b) => b.priority - a.priority);
}

export async function loadMetros(progress) {
  await regionReady;
  for (const [i, city] of metros.entries()) {
    const { x, z, id } = city;
    const response = await fetch("/terrain/" + id + ".json");
    if (!response.ok) throw Error("Missing " + id + " map");
    const data = await response.json(),
      project = ([a, b]) => [a + x, b + z];
    zone = id;
    const [sx, sz, yaw] = data.spawn;
    city.start = { x: x + sx, z: z + sz, yaw, y: 0 };
    city.street = data.street === "Unclassified" ? city.label : data.street;
    city.roads = data.roads.length;
    city.buildings = data.buildings.length;
    const water = data.water.map((r) => r.map(project));
    for (const ring of water) {
      line(waterPath, ring);
      waterPath.closePath();
    }
    const roads = data.roads.map(([name, w, path]) => [
      name,
      w,
      path.map(project),
    ]);
    const local = venues.filter((v) => v.id === id);
    for (const v of local) furnish(v, rigid);
    assemble({
      land: data.land.map(project),
      park: data.park.map(project),
      coast: [
        [
          [-800, -800],
          [800, -800],
          [800, 800],
          [-800, 800],
        ].map(project),
      ],
      roads,
      buildings: data.buildings.map(([h, pts], lot) => [
        Math.max(1, Math.round(h / 3.35)),
        pts.map(project),
        h,
        local.find((v) => v.lot === lot),
      ]),
    });
    outskirts(city, (vertices, mat) => {
      const ground = buffer();
      color.set(0xffffff);
      for (const [x, z] of vertices)
        vertex(ground, x, 0, z, x * 0.24, z * 0.24);
      build(ground, mat);
      flatLand.add(rigid(ground.positions).collider.handle);
    });
    await cityDetails(city, roads, rigid);
    const obstacles = streetLife(city, data);
    if (obstacles.length) rigid(obstacles);
    progress(
      78 + i * 4,
      "Preparing " + city.name + " · " + city.buildings + " buildings",
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  zone = "";
  level = -1;
  beachVisibility(new V());
}
export async function loadBeach() {
  const response = await fetch("/terrain/south-beach.json");
  if (!response.ok) throw Error("Missing South Beach district");
  const data = await response.json();
  data.buildings = data.buildings.filter(
    ([, ring]) => !occupiesAirfield(ring, hubs) && !blocksHighway(ring),
  );
  assemble(data);
  connector();
  beachVisibility(new V());
}
export function drawBeach(ctx, p, zoom = 1) {
  if (p && p.x < 4) return;
  ctx.save();
  drawRegions(ctx, p, zoom);
  ctx.fillStyle = "#aab3b7";
  ctx.fillRect(125, -227, 675, 22);
  if (!p || p.x > 665) {
    ctx.fillStyle = "#405453";
    ctx.fill(landPath);
    ctx.fillStyle = "#0a3243";
    ctx.fill(waterPath);
    if (!p && zoom >= 1.5) {
      ctx.fillStyle = "#293543";
      ctx.fill(footprints);
    }
    ctx.strokeStyle = "#aab9b9";
    ctx.lineWidth = 9;
    if (!p) ctx.stroke(roadPath);
    else
      for (const t of tiles.values()) {
        if (t.objects.some((m) => m.visible)) ctx.stroke(t.paths);
      }
    ctx.strokeStyle = "#efba79";
    ctx.lineWidth = 13;
    if (!p) ctx.stroke(majorPath);
  }
  ctx.restore();
}

// Reuse the same facade UVs and collision winding as the central districts.
// Streamed tiles never append to the permanent canvas paths or street graph.
const regionMaterials = new Map();
function buildRegion(city, rows) {
  if (!regionMaterials.has(city.id))
    regionMaterials.set(city.id, [
      frontage(city.id),
      new T.MeshStandardMaterial({
        ...asphaltMaps,
        vertexColors: true,
        roughness: 0.82,
      }),
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    ]);
  const t = {
    walls: buffer(),
    road: buffer(),
    trim: buffer(),
    paths: new Path2D(),
  };
  const roads = [];
  zone = city.id;
  streamingTile = t;
  try {
    for (const [i, row] of rows.entries()) {
      const [w, data, a, b, u, v] = row;
      if (w > 0) {
        const path = [
          [city.x + a, city.z + b],
          [city.x + u, city.z + v],
        ];
        const road = [data, w, path];
        street(road, i);
        if (w >= 5.5) roads.push(road);
      } else {
        // Replace the survey's extruded tower fragments, including antenna panels.
        if (
          city.id === "tokyo" &&
          w <= -40 &&
          data.some(([x, z]) => Math.hypot(x - 4061, z - 100) < 60)
        )
          continue;
        const pts = data.map(([x, z]) => [city.x + x, city.z + z]);
        if (w < -1 && blocksHighway(pts)) continue;
        if (w < -1) building([Math.max(1, Math.round(-w / 3.35)), pts, -w], i);
        else {
          color.set(w === 0 ? 0x70885d : 0x36748e);
          for (const triangle of T.ShapeUtils.triangulateShape(
            pts.map((p) => new T.Vector2(...p)),
            [],
          ))
            for (const k of triangle)
              vertex(t.trim, pts[k][0], 0.008, pts[k][1], 0, 0);
        }
      }
    }
  } finally {
    zone = "";
    streamingTile = null;
  }
  const materials = regionMaterials.get(city.id);
  const meshes = [t.walls, t.road, t.trim]
    .map((g, i) => build(g, materials[i], i === 0))
    .filter(Boolean);
  const physics = t.walls.positions.length
    ? rigid(t.walls.positions, true)
    : null;
  // Support bridges where the coastal mesh ends under a road.
  const deck =
    city.sea && t.road.positions.length
      ? rigid(t.road.positions.map((v, i) => (i % 3 === 1 ? 0 : v)))
      : null;
  if (deck) flatLand.add(deck.collider.handle);
  const removeTraffic = streetsForActors(roads, true);
  const paths = t.paths;
  return {
    paths,
    release() {
      removeTraffic();
      for (const obj of meshes) {
        obj.removeFromParent();
        obj.geometry.dispose();
      }
      if (deck) {
        flatLand.delete(deck.collider.handle);
        world.removeCollider(deck.collider, true);
        sim.remove(deck.body);
      }
      if (physics) {
        world.removeCollider(physics.collider, true);
        sim.remove(physics.body);
      }
    },
  };
}
