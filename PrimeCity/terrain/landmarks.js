import { T, V, scene, solid, canvas, model } from "../core.js";
import { batch, board } from "./highway.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Batch architectural members by material so a skyline does not require
// separate draw calls for every cross brace or floor band.
function shell(x, z, name, angle, light) {
  const group = new T.Group();
  group.name = name;
  group.position.set(x, 0, z);
  group.rotation.y = -angle;
  const groups = new Map(),
    up = new V(0, 1, 0);
  function put(g, c) {
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(g);
  }
  function beam(a, b, size, c) {
    const d = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5);
    put(
      new T.BoxGeometry(size, d.length(), size)
        .applyQuaternion(
          new T.Quaternion().setFromUnitVectors(up, d.normalize()),
        )
        .translate(...mid.toArray()),
      c,
    );
  }
  function finish() {
    for (const [color, list] of groups) {
      const mesh = new T.Mesh(
        mergeGeometries(list),
        new T.MeshStandardMaterial({ color, metalness: 0.56, roughness: 0.31 }),
      );
      if (color === light || color === 0xff3020) {
        mesh.material.emissive.setHex(color);
        mesh.material.emissiveIntensity = 1.9;
      }
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
  }
  scene.add(group);
  return { beam, put, finish };
}
// Profiles are [height, leg centre, leg half-width] in metres.
// The Tokyo footprint is aligned to the surveyed street, not world axes.
function latticeTower(x, z, tokyo = false) {
  const angle = tokyo ? 0.59 : 0,
    light = tokyo ? 0xff7631 : 0xffbb54,
    steel = tokyo ? 0xdf3717 : 0x75503b,
    trim = tokyo ? 0xfff5df : 0xb78553,
    glass = 0x284057,
    dark = 0x392f31,
    { beam, put, finish } = shell(
      x,
      z,
      tokyo ? "Tokyo Tower" : "Eiffel Tower",
      angle,
      light,
    );
  const profile = tokyo
    ? [
        [1.5, 34, 4],
        [30, 25, 3],
        [65, 17, 2.5],
        [105, 11, 1.7],
        [145, 8, 1.2],
        [175, 7, 1],
        [199, 6, 1],
        [225, 5, 0.8],
        [250, 4, 0.7],
        [270, 2, 0.45],
      ]
    : [
        [1.5, 51, 10],
        [29, 39, 8],
        [57, 29, 6],
        [88, 21, 5],
        [115, 15, 4],
        [145, 10, 3],
        [175, 7, 2.5],
        [215, 5, 2],
        [250, 4, 1.6],
        [276, 3.4, 1.3],
        [298, 2, 0.8],
      ];
  const box = (w, h, d, y, c) =>
    put(new T.BoxGeometry(w, h, d).translate(0, y, 0), c);
  const foot = profile[0][1],
    size = profile[0][2] * 2;
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      const base = new V(u * foot, 0, v * foot);
      put(
        new T.BoxGeometry(size + 1, 3, size + 1).translate(base.x, 1.5, base.z),
        0xa89883,
      );
      base.applyAxisAngle(new V(0, 1, 0), -angle);
      solid(x + base.x, 5, z + base.z, size, 10, size);
      for (let i = 1; i < profile.length; i++) {
        const [y, r, w] = profile[i - 1],
          [Y, R, W] = profile[i],
          color = tokyo && (i === 6 || i === 8) ? trim : steel,
          thick = i < 4 ? 1.04 : 0.55,
          point = (a, b, t) =>
            new V(
              u * (r + (R - r) * t) + a * (w + (W - w) * t),
              y + (Y - y) * t,
              v * (r + (R - r) * t) + b * (w + (W - w) * t),
            );
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            beam(point(a, b, 0), point(a, b, 1), thick, color);
            for (let j = 0; j < 3; j++) {
              beam(
                point(a, b, j / 3),
                point(-a, b, (j + 1) / 3),
                thick * 0.48,
                color,
              );
              beam(
                point(a, b, j / 3),
                point(a, -b, (j + 1) / 3),
                thick * 0.48,
                color,
              );
            }
          }
        if (y >= (tokyo ? 30 : 115)) {
          const side = (h, r) => new V(u * r, h, v * r);
          beam(side(y, r), side(Y, -R), thick, color);
          beam(side(y, r), side(y, -r), thick, color);
          beam(side(y, r), side(Y, R).setX(-u * R), thick, color);
          beam(side(y, r), side(y, r).setX(-u * r), thick, color);
        }
        if (!tokyo) beam(point(u, v, 0), point(u, v, 1), 0.43, light);
      }
      // Spandrels below the first observation floor.
      if (!tokyo) {
        const p = (i, dy = 0) => {
          const t = (Math.PI * i) / 28,
            h = 9 + 41 * Math.sin(t) + dy,
            a = 46 * Math.cos(t),
            b = u * (54 - 0.42 * h);
          return v === 1 ? new V(a, h, b) : new V(b, h, a);
        };
        for (let i = 0; i < 28; i++) {
          beam(p(i), p(i + 1), 1.6, steel);
          beam(p(i, 3), p(i + 1, 3), 0.65, trim);
          beam(p(i), p(i + 1, 3), 0.42, trim);
          beam(p(i, -0.9), p(i + 1, -0.9), 0.32, light);
          const a = p(i, 3);
          beam(
            a,
            v === 1 ? new V(a.x, 56, u * 30) : new V(u * 30, 56, a.z),
            0.55,
            steel,
          );
        }
      }
    }
  for (const [h, w, height] of tokyo
    ? [
        [145, 38, 12],
        [250, 17, 9],
      ]
    : [
        [57, 72, 5],
        [115, 40, 5],
        [276, 18, 7],
      ]) {
    box(w, height, w, h, glass);
    solid(x, h, z, w, height, w);
    for (const sign of [-1, 1]) {
      box(w + 2, 1.4, w + 2, h + (sign * height) / 2, steel);
      // Only the deck perimeter is illuminated. Keep its underside in shade.
      const rim = w / 2 + 1,
        level = h + sign * (height / 2 + 0.7);
      for (const side of [-rim, rim]) {
        beam(new V(side, level, -rim), new V(side, level, rim), 0.38, light);
        beam(new V(-rim, level, side), new V(rim, level, side), 0.38, light);
      }
      for (let i = -8; i <= 8; i++) {
        const a = (i * w) / 16,
          b = (sign * w) / 2;
        for (const [sx, sz] of [
          [a, b],
          [b, a],
        ])
          beam(
            new V(sx, h - height / 2, sz),
            new V(sx, h + height / 2, sz),
            0.35,
            trim,
          );
      }
    }
    box(w + 0.4, 0.55, w + 0.4, h, dark);
  }
  if (tokyo) {
    box(39, 19, 39, 9.5, 0xbfb8a7);
    solid(x, 9.5, z, 39, 19, 39);
    for (let i = 1; i <= 4; i++) box(39.3, 1.9, 39.3, i * 4, glass);
    for (const h of [165, 193, 219, 240, 266])
      box(14 - (h - 165) * 0.06, 1, 14 - (h - 165) * 0.06, h, trim);
  }
  const start = tokyo ? 270 : 298,
    top = tokyo ? 333 : 330;
  for (let i = 0; i < 9; i++) {
    const h = (top - start) / 9,
      r = (tokyo ? 2.5 : 1.65) * (1 - i * 0.095);
    put(
      new T.CylinderGeometry(r * 0.91, r, h, 12).translate(
        0,
        start + (i + 0.5) * h,
        0,
      ),
      i % 2 ? trim : steel,
    );
  }
  put(new T.SphereGeometry(0.7, 10, 6).translate(0, top - 0.7, 0), 0xff3020);
  finish();
}
function curtainTexture(lit) {
  // Shared 32-bay by 32-floor glass grid. A fixed seed keeps room lighting
  // registered to its mullions, regardless of the order of city streaming.
  const map = canvas(512, 1024, (ctx, w, h) => {
    let seed = 27397;
    const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    ctx.fillStyle = lit ? "#000000" : "#a7c7d3";
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 32; row++) {
      const y = row * 32;
      for (let column = 0; column < 32; column++) {
        const x = column * 16,
          tone = random(),
          occupied = random();
        const tint = lit
          ? occupied > 0.84
            ? "#ffd498"
            : occupied > 0.72
              ? "#8dbbcd"
              : "#14222c"
          : tone > 0.48
            ? "#46809d"
            : "#376b89";
        ctx.fillStyle = tint;
        ctx.fillRect(x + 1, y + 2, 15, 25);
        ctx.fillStyle = lit ? "#03090f" : "#17344b";
        ctx.fillRect(x + 1, y + 26, 15, 5);
        ctx.fillStyle = lit ? "#101720" : "#79a3b7";
        ctx.fillRect(x + 1, y + 2, 15, 2);
        if (lit && occupied > 0.72) {
          ctx.fillStyle = "#212c38";
          ctx.fillRect(x + 6, y + 3, 1, 23);
        }
      }
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}
function burj(x, z, rigid) {
  // One connected perimeter per tier. The three wings recede in sequence,
  // avoiding the previous overlapping cylinders and coplanar floor plates.
  const group = new T.Group();
  group.name = "Burj Khalifa";
  group.position.set(x, 0, z);
  const glass = [],
    uv = [],
    aluminium = [],
    illumination = [],
    collision = [];
  const point = (angle, u, v) => [
    Math.cos(angle) * u - Math.sin(angle) * v,
    Math.sin(angle) * u + Math.cos(angle) * v,
  ];
  function footprint(reach, r) {
    const ring = [];
    for (let wing = 0; wing < 3; wing++) {
      const a = (wing * 2 * Math.PI) / 3 + 0.38;
      ring.push(point(a, r / Math.sqrt(3), -r));
      for (let k = 0; k <= 12; k++) {
        const arc = (k / 12 - 0.5) * Math.PI;
        ring.push(
          point(a, reach[wing] - r + r * Math.cos(arc), r * Math.sin(arc)),
        );
      }
    }
    return ring;
  }
  function skin(list, ring, base, top, expand = 1) {
    let along = 0;
    ring.forEach(([a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      const x0 = a * expand,
        z0 = b * expand,
        x1 = c * expand,
        z1 = d * expand;
      list.push(
        x0,
        base,
        z0,
        x0,
        top,
        z0,
        x1,
        top,
        z1,
        x1,
        top,
        z1,
        x1,
        base,
        z1,
        x0,
        base,
        z0,
      );
      if (list === glass) {
        const u = along / 52,
          v = base / 128,
          U = (along += Math.hypot(c - a, d - b)) / 52,
          V = top / 128;
        uv.push(u, v, u, V, U, V, U, V, U, v, u, v);
      }
    });
  }
  const reach = [47, 44, 41];
  let base = 0;
  const tops = [
    92, 140, 184, 224, 264, 300, 336, 368, 400, 432, 460, 488, 512, 536, 556,
    576, 592, 608, 624,
  ];
  for (let i = 0; i < tops.length; i++) {
    const top = tops[i],
      r = Math.min(12.9, Math.min(...reach) * 0.47);
    const ring = footprint(reach, r);
    skin(glass, ring, base, top);
    skin(aluminium, ring, top - 2.7, top, 1.007);
    skin(illumination, ring, top - 1.1, top - 0.47, 1.011);
    if (!i) {
      skin(aluminium, ring, 0, 1.35, 1.01);
      skin(illumination, ring, 6.1, 6.42, 1.012);
    }
    for (let k = 0; k < ring.length; k++) {
      const [a, b] = ring[k],
        [c, d] = ring[(k + 1) % ring.length];
      aluminium.push(0, top, 0, c, top, d, a, top, b);
      if (k % 14 === 7) {
        // A slim stainless fin marks each wing crest.
        const u = a * 0.999,
          v = b * 0.999,
          q = 0.46 / Math.hypot(u, v);
        skin(
          aluminium,
          [
            [u - v * q, v + u * q],
            [u + v * q, v - u * q],
            [u * (1 + q), v * (1 + q)],
          ],
          base,
          top,
        );
      }
    }
    base = top;
    reach[i % 3] = Math.max(6.6, reach[i % 3] - 6.5);
  }
  // A sequence of steel shafts narrows into a separate antenna tip.
  for (const [top, lower, upper] of [
    [652, 6.75, 6.3],
    [685, 5.7, 5.2],
    [711, 4.55, 4.3],
    [735, 3.7, 3.6],
    [761, 3, 2.8],
    [790, 2.1, 1.9],
    [820, 1.2, 0.82],
    [828, 0.61, 0.29],
  ]) {
    const ring = [];
    for (let k = 0; k < 16; k++) ring.push(point((k * Math.PI) / 8, 1, 0));
    for (let i = 0; i < 16; i++) {
      const [a, b] = ring[i],
        [c, d] = ring[(i + 1) % 16];
      aluminium.push(
        a * lower,
        base,
        b * lower,
        a * upper,
        top,
        b * upper,
        c * upper,
        top,
        d * upper,
        c * upper,
        top,
        d * upper,
        c * lower,
        base,
        d * lower,
        a * lower,
        base,
        b * lower,
        0,
        top,
        0,
        c * upper,
        top,
        d * upper,
        a * upper,
        top,
        b * upper,
      );
    }
    skin(illumination, ring, top - 1.2, top, upper + 0.07);
    base = top;
  }
  function surface(list, material) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(list, 3));
    if (list === glass)
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new T.Mesh(g, material);
    m.castShadow = list === glass;
    m.receiveShadow = list !== illumination;
    group.add(m);
  }
  surface(
    glass,
    new T.MeshStandardMaterial({
      map: curtainTexture(false),
      emissiveMap: curtainTexture(true),
      emissive: 0xffe9d0,
      emissiveIntensity: 0.62,
      metalness: 0.34,
      roughness: 0.21,
    }),
  );
  surface(
    aluminium,
    new T.MeshStandardMaterial({
      color: 0xcadce6,
      metalness: 0.63,
      roughness: 0.31,
    }),
  );
  surface(
    illumination,
    new T.MeshBasicMaterial({ color: 0xffdd9c, toneMapped: false }),
  );
  scene.add(group);
  for (const list of [glass, aluminium])
    for (let i = 0; i < list.length; i += 3)
      collision.push(x + list[i], list[i + 1], z + list[i + 2]);
  rigid(collision, true);
}
function crossing(x, z) {
  const { box, finish } = batch();
  for (const [u, v, angle] of [
    [0, 0, 0.75],
    [0, 11, 0.03],
    [0, -11, 0.03],
    [12, 0, 1.47],
    [-12, 0, 1.47],
  ])
    for (let i = -5; i <= 5; i++)
      box(
        x + u + Math.cos(angle) * i * 1.4,
        0.082,
        z + v - Math.sin(angle) * i * 1.4,
        0.76,
        0.012,
        4.5,
        0xf4f2eb,
        angle,
      );
  finish();
}
async function importedBurj(x, z, rigid) {
  const root = await model("imports/free__burj_khalifa_dubai.glb", "y", 828);
  // The export spans 107.62 m from its pivot. Match the game's 48 m
  // clear parcel without changing deck or spire elevations.
  root.scale.set(0.44, 1, 0.44);
  root.name = "Burj Khalifa";
  root.position.set(x, 0, z);
  root.updateMatrixWorld(true);
  const shell = [],
    detail = [];
  root.traverse((n) => {
    if (!n.isMesh) return;
    const pane = /vitres/i.test(n.material.name);
    n.castShadow = pane;
    if (!pane) {
      detail.push(n);
      return;
    }
    n.material.side = T.DoubleSide;
    n.material.color.setHex(0x86b7cf);
    n.material.metalness = 0.45;
    n.material.roughness = 0.23;
    // Only the continuous glass envelope blocks movement. Ignore the fine trim.
    const geo = n.geometry,
      pos = geo.attributes.position,
      v = new V();
    for (let i = 0; i < (geo.index?.count ?? pos.count); i++) {
      v.fromBufferAttribute(
        pos,
        geo.index ? geo.index.getX(i) : i,
      ).applyMatrix4(n.matrixWorld);
      shell.push(v.x, v.y, v.z);
    }
  });
  if (!shell.length) throw Error("Burj glass mesh missing");
  rigid(shell, true);
  const lod = new T.LOD(),
    near = new T.Group();
  root.add(lod);
  lod.addLevel(near, 0);
  lod.addLevel(new T.Group(), 1100, 0.12);
  near.updateWorldMatrix(true, false);
  for (const n of detail) near.attach(n);
  root.userData.imported = true;
  scene.add(root);
}
export async function cityDetails({ x, z, id, name }, roads, rigid) {
  if (id === "dubai") {
    try {
      await importedBurj(x, z, rigid);
    } catch (e) {
      console.warn("Burj fallback", e);
      burj(x, z, rigid);
    }
  } else if (id === "paris") latticeTower(x, z);
  else {
    crossing(x, z);
    latticeTower(x + 4061, z + 100, true);
  }
  board(
    name.toUpperCase(),
    "CITY CENTRE    ↑    •    AIRPORT    ↓",
    x,
    6,
    z + 774,
    0,
    14,
    3,
  );
  const placed = [];
  for (const [label, w, path] of roads) {
    if (placed.length >= 15) break;
    if (
      w < 9 ||
      /Primary|Secondary|Service|Residential|Unclassified/.test(label)
    )
      continue;
    const [a, b] = path[0],
      [c, d] = path[1];
    if (
      Math.hypot(a - c, b - d) < 24 ||
      placed.some(([u, v]) => Math.hypot(u - a, v - b) < 170)
    )
      continue;
    placed.push([a, b]);
    const angle = Math.atan2(a - c, b - d);
    board(label, "↑   " + name.toUpperCase(), a, 5.8, b, angle, 8, 1.5);
  }
}
