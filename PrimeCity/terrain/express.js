import { cuts } from "./cuts.js";
import {
  spans,
  inland,
  offshore,
  localGaps,
  nearEntrance,
} from "./intersections.js";
import { bridges } from "./bridges.js";
import { sim } from "../physics/world.js";
import { junctionGeometry } from "./bends.js";
import { asphaltMaps } from "../rendering/surfaces.js";
import { T, R, world, scene, solid } from "../core.js";
import { batch, board } from "./highway.js";
import { metros } from "./hubs.js";
import { streetsForActors } from "./coastalLife.js";

// Keep the collision and rendered spans identical. Only an actual merge
// breaks the rail. Connecting roads remain flush right up to the tangent.
export function express(x, z, w, d) {
  const along = w > d,
    span = Math.max(w, d),
    half = Math.min(w, d) / 2;
  const to = (a, b) => (along ? [a, z + b] : [x + b, a]);
  const gap = along ? x : z;
  const from = gap - span / 2,
    toEnd = gap + span / 2;
  if ((along && z === 0) || z === -1054) {
    const count = Math.ceil(span / 155);
    const path = Array.from({ length: count + 1 }, (_, i) =>
      to(from + (span * i) / count, 0),
    );
    streetsForActors([["World Express", half * 2 - 6, path]]);
  }
  for (let start = from; start < toEnd; start += 312) {
    const end = Math.min(start + 312, toEnd),
      { box, finish } = batch();
    function stripe(a, b, length, width, tint) {
      const [u, v] = to(a, b);
      box(
        u,
        0.045,
        v,
        along ? length : width,
        0.013,
        along ? width : length,
        tint,
      );
    }
    for (const side of [-1, 1]) {
      stripe((start + end) / 2, side * 0.18, end - start, 0.13, 0xffbc49);
      const gaps = localGaps(x, z, along, side);
      for (const [a, b] of spans(start, end, gaps)) {
        if (b <= a) continue;
        const m = (a + b) / 2,
          [u, v] = to(m, side * (half - 0.34));
        stripe(m, side * (half - 0.92), b - a, 0.18, 0xfaf6e8);
        parapet(box, u, v, b - a, along);
      }
      for (let a = start + 4; a < end - 2; a += 12) {
        for (const n of [1, 2])
          stripe(a, (n * side * half) / 3, 4.2, 0.14, 0xf6f8ff);
        if (gaps.some(([l, r]) => a >= l - 1 && a <= r + 1)) continue;
        const [u, v] = to(a, side * (half - 0.34));
        box(u, 1.22, v, 0.35, 0.09, 0.35, 0xffc867, 0, true);
        if ((a - start - 4) % 60 === 0) {
          box(u, 4.9, v, 0.15, 9.8, 0.15, 0x405262);
          const [lx, lz] = to(a, side * (half - 1.7));
          box(
            lx,
            9.8,
            lz,
            along ? 0.44 : 3,
            0.18,
            along ? 3 : 0.44,
            0xfdf0be,
            0,
            true,
          );
        }
      }
    }
    finish();
  }
}

function parapet(box, x, z, len, along) {
  box(x, 0.53, z, along ? len : 0.52, 1.06, along ? 0.52 : len, 0x8592a0);
  box(x, 1.12, z, along ? len : 0.54, 0.14, along ? 0.54 : len, 0xd2d4ca);
  solid(x, 0.6, z, along ? len + 0.06 : 0.54, 1.2, along ? 0.54 : len + 0.06);
}

function junctions() {
  const { box: beam, finish: commit } = batch();
  // Taper the 26-to-32 m deck seam instead of an exposed step in the rail.
  for (const side of [-1, 1]) {
    beam(
      3924,
      0.59,
      14.16 * side,
      48.15,
      1.18,
      0.54,
      0x8192a0,
      -side * Math.atan2(3, 48),
      false,
      0,
      true,
    );
  }
  commit();
  for (const [x, z, yaw, turn] of [
    [3968, 0, -Math.PI / 2, "LEFT"],
    [4324, -356, Math.PI, "RIGHT"],
    [4324, -1228, 0, "RIGHT"],
    [4680, -1584, Math.PI / 2, "LEFT"],
  ]) {
    const { box, finish } = batch();
    for (const sign of [-1, 1])
      box(
        x + Math.cos(yaw) * sign * 15.66,
        3.75,
        z - Math.sin(yaw) * sign * 15.66,
        0.32,
        7.5,
        0.32,
        0x697886,
      );
    box(x, 7.35, z, 31.6, 0.44, 0.44, 0x697886, yaw);
    board(
      "CURVE " + turn + "   /   200 M",
      "ADVISORY   •   110 KM/H",
      x + Math.sin(yaw) * 0.4,
      6.4,
      z + Math.cos(yaw) * 0.4,
      yaw,
      15,
      3,
    );
    finish();
  }
  const material = new T.MeshStandardMaterial({
    ...asphaltMaps,
    color: 0x858892,
  });
  for (const { triangles, rails, marks } of junctionGeometry()) {
    const { box, finish } = batch();
    const pos = new Float32Array(triangles);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(pos, 3));
    const uv = [];
    for (let i = 0; i < pos.length; i += 3)
      uv.push(pos[i] / 320, -pos[i + 2] / 864);
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    const m = new T.Mesh(geometry, material);
    m.receiveShadow = true;
    m.position.y = 0.02;
    scene.add(m);
    sim.mesh(pos);
    world.createCollider(
      R.ColliderDesc.trimesh(
        pos,
        Uint32Array.from({ length: pos.length / 3 }, (_, i) => i),
      ),
    );
    function beam(a, b, w, h, dy, tint, barrier = false) {
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        rise = b[1] - a[1];
      box(
        (a[0] + b[0]) / 2,
        dy + (a[1] + b[1]) / 2,
        (a[2] + b[2]) / 2,
        Math.hypot(dx, dz, rise) + 0.06,
        h,
        w,
        tint,
        Math.atan2(-dz, dx),
        false,
        Math.atan2(rise, Math.hypot(dx, dz)),
        barrier,
      );
    }
    for (const [a, b] of rails) {
      beam(a, b, 0.54, 1.18, 0.59, 0x8192a0, true);
      box(a[0], a[1] + 1.23, a[2], 0.34, 0.105, 0.34, 0xffbd47, 0, true);
    }
    for (const [a, b, tint, w] of marks) beam(a, b, w, 0.016, 0.048, tint);
    finish();
  }
}

// Stay cables and twin towers at regular spans. All geometry is batched
// with the adjacent lamps. Keep the carriageway and port exits clear.
function bridgeSpan(box, x, z, d) {
  for (const sign of [-1, 1]) {
    const edge = z + sign * (d * 0.5 + 0.88);
    box(x, 14, edge, 2.1, 39, 1.65, 0xb4c1ce);
    box(x, 16, edge - sign * 0.86, 0.48, 34, 0.07, 0xffb37a, 0, true);
    box(x, 33.7, edge, 0.65, 0.43, 0.63, 0xff3e23, 0, true);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const run = 18 + j * 9.5,
          rise = 18 + j * 1.82;
        box(
          x + side * run * 0.5,
          rise * 0.5 + 0.65,
          edge,
          Math.hypot(run, rise),
          0.12,
          0.12,
          0xd6e0eb,
          0,
          false,
          -side * Math.atan2(rise, run),
        );
      }
      box(x + side * 54, -0.58, edge, 108, 1.8, 2, 0x647381);
      for (let k = 0; k < 7; k++)
        box(
          x + side * (k * 14 + 7),
          0.57,
          edge,
          0.32,
          0.47,
          0.35,
          0xffcf6b,
          0,
          true,
        );
    }
  }
  box(x, 25, z, 1.6, 1.45, d + 1.8, 0x899ead);
  box(x, 24.2, z, 1.3, 0.13, d + 1.8, 0xfdc275, 0, true);
}
// Offshore wind farm.
function windFarm(box, x, z) {
  for (let j = 0; j < 4; j++) {
    const a = x + j * 71,
      b = z + 104 + 38 * (j % 2),
      h = 40 + 5 * (j % 3);
    box(a, h * 0.5 - 2, b, 1.85, h + 4, 1.85, 0xe0e5ed);
    box(a, h, b, 2.6, 2.6, 5.2, 0xdce2ea);
    for (let k = 0; k < 3; k++) {
      const angle = j * 1.78 + (k * Math.PI * 2) / 3;
      box(
        a + Math.cos(angle) * 11,
        h + Math.sin(angle) * 11,
        b - 3,
        22,
        1.05,
        0.42,
        0xeef5ff,
        0,
        false,
        angle,
      );
    }
  }
}
// Repeat one lane texture across the coastal expressway instead of creating
// individual meshes for tens of thousands of dashes.
export function coastalHighway(x, z, w, d) {
  junctions();
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const g = canvas.getContext("2d");
  g.fillStyle = "#555862";
  g.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 72000; i++) {
    g.fillStyle = i % 2 ? "#ffffff15" : "#10142425";
    g.fillRect(Math.random() * 512, Math.random() * 1024, 2, 2);
  }
  for (const side of [-1, 1]) {
    for (let lane = 0; lane < 3; lane++) {
      const y = 512 + side * (83 + 166 * lane);
      for (const tire of [-27, 27]) {
        const wash = g.createLinearGradient(0, y + tire - 21, 0, y + tire + 21);
        wash.addColorStop(0, "#17162100");
        wash.addColorStop(0.5, "#17162144");
        wash.addColorStop(1, "#17162100");
        g.fillStyle = wash;
        g.fillRect(0, y + tire - 21, 512, 42);
      }
    }
    g.fillStyle = "#e3dfcd";
    for (let k = 0; k < 512; k += 16) g.fillRect(k, 512 + side * 504 - 4, 7, 8);
    g.fillStyle = "#ffc658";
    g.fillRect(0, 512 + side * 6 - 2, 512, 4);
    g.fillStyle = "#eeeade";
    g.fillRect(0, 512 + side * 495, 512, 6);
    for (const n of [1, 2]) g.fillRect(0, 512 + n * side * 166, 180, 5);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = Math.round(w / 12);
  const mat = new T.MeshStandardMaterial({ map, roughness: 0.69 });
  const start = x - w / 2;
  for (let a = 0; a < w; a += 2000) {
    const len = Math.min(w - a, 2000),
      cx = start + a + len / 2;
    const geo = new T.PlaneGeometry(len, d),
      uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (a + uv.getX(i) * len) / w);
    const m = new T.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, 0.018, z);
    m.receiveShadow = true;
    scene.add(m);
    solid(cx, -0.5, z, len, 1, d);
    // Long barriers use a single collider per clear span.
    const { box, finish } = batch();
    const lo = cx - len / 2,
      hi = cx + len / 2,
      edge = z + d / 2 - 0.38;

    for (let pos = lo + 230; pos < hi - 110; pos += 1000) {
      if (nearEntrance(pos, 110)) continue;
      bridgeSpan(box, pos, z, d);
      if ((a / 2000) % 3 !== 1) windFarm(box, pos + 220, z);
    }
    // A flush apron bridges the survey seam even while the next tile streams.
    for (const [left, right] of cuts.coast) {
      const l = Math.max(left, lo),
        r = Math.min(right, hi);
      if (r <= l || metros.some((c) => l < c.x + 92 && r > c.x - 92)) continue;
      const mid = (l + r) / 2,
        edge = z - d / 2;
      box(mid, -0.5, edge - 2.5, r - l, 1, 5, 0x565960, 0, false, 0, true);
      box(mid, 0.02, edge - 2.5, r - l, 0.006, 5, 0x565960);
      for (let i = l + 1; i < r - 1; i += 3)
        box(i, 0.042, edge - 0.4, 1.35, 0.012, 0.3, 0xfff0d3);
    }
    // Side roads enter from land. Keep the seaward edge closed except at airport ramps.
    for (const side of [-1, 1]) {
      for (const [from, to] of spans(lo, hi, side < 0 ? inland : offshore))
        parapet(
          box,
          (from + to) / 2,
          z + side * (d / 2 - 0.34),
          to - from,
          true,
        );
    }
    if (hi >= 105000) parapet(box, hi - 0.34, z, d, false);
    for (let u = lo + 20; u < hi; u += 50) {
      if (nearEntrance(u, 12)) continue;
      if (Math.round((u - start - 20) / 50) % 6 === 0) {
        box(u, 7.6, z, 0.45, 0.55, d, 0x617380);
        box(u, 3.8, z - d / 2 + 0.32, 0.32, 7.6, 0.32, 0x617380);
        for (const sign of [-1, 1]) {
          box(u, 6.56, z + sign * 7.8, 0.34, 1.62, 13.5, 0x164544);
          for (let k = 0; k < 3; k++) {
            const line = z + sign * (2.65 + 5.2 * k);
            for (const slope of [-1, 1])
              box(
                u - sign * 0.2,
                6.58,
                line + slope * 0.19,
                0.56,
                0.12,
                0.08,
                0x72ffca,
                Math.PI / 2,
                true,
                slope * 0.65,
              );
          }
        }
      }
      box(u, 5, edge, 0.15, 10, 0.15, 0x32434e);
      box(u, 10, edge - 2, 0.15, 0.16, 4.1, 0x41576a);
      box(u, 9.9, edge - 3.55, 0.4, 0.12, 1.36, 0xffeac2, 0, true);
      box(u, 1, edge - 0.22, 0.32, 0.22, 0.09, 0xffaf43, 0, true);
    }
    finish();
  }
  // Reserve a clear corridor through each region for the airport link.
  for (const city of metros) {
    const length = city.bounds[3] - 800;
    const strip = new T.Mesh(new T.PlaneGeometry(length, 18), mat);
    const uv = strip.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * length) / w);
    strip.rotation.order = "YXZ";
    strip.rotation.set(-Math.PI / 2, Math.PI / 2, 0);
    for (const [a, b] of bridges[city.id] || []) {
      const { box, finish } = batch(),
        middle = city.z + (a + b) / 2;
      for (const side of [-1, 1]) {
        const edge = city.x + side * 8.77;
        solid(edge, 0.66, middle, 0.44, 1.32, b - a);
        box(edge, 0.56, middle, 0.44, 1.12, b - a, 0x8494a6);
        box(edge, 1.22, middle, 0.41, 0.18, b - a, 0xe7e3cb);
        for (let t = a + 3; t < b; t += 8)
          box(
            edge - 0.23 * side,
            0.94,
            city.z + t,
            0.04,
            0.14,
            0.28,
            0xffc667,
            0,
            true,
          );
      }
      finish();
    }
    strip.position.set(city.x, 0.023, city.z + 800 + length / 2);
    scene.add(strip);
    solid(city.x, -1, strip.position.z, 18, 2, length);
    streetsForActors([
      [
        "Airport Link",
        16,
        Array.from({ length: length / 100 + 1 }, (_, i) => [
          city.x,
          city.z + 800 + i * 100,
        ]),
      ],
    ]);
  }
  const path = Array.from({ length: Math.ceil(w / 140) + 1 }, (_, i) => [
    start + Math.min(i * 140, w),
    z,
  ]);
  streetsForActors([["Coastal Expressway", d - 4, path]]);
  for (const c of metros)
    for (const side of [-1, 1])
      board(
        c.name.toUpperCase() + "   /   200 M",
        "CITY ↑     •     AIRPORT & PORT ↓",
        c.x + 200 * side,
        6,
        z + side * 7,
        (side * Math.PI) / 2,
        16,
        3,
      );
}
