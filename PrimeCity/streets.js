import { masonry, wallMaps } from "./rendering/surfaces.js";
import { shopIndex, storefront, interiors } from "./interiors.js";
import { rampX } from "./terrain/route.js";
import { surface } from "./rendering/materials.js";
import { lod as reduced } from "./detail.js";
import { quality } from "./quality.js";
import { T, V, scene, raw, solid, canvas, rng, low } from "./core.js";
import { assets } from "./config.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { blocks as streets, avenues as crossings } from "./dispatch.js";
export { streets, crossings };
const palmsByBlock = [],
  staticGlows = [],
  wires = [];
const batches = new Map(),
  geo = new T.BoxGeometry(),
  point = new T.Object3D();
const white = 0xf3ebd8,
  yellow = 0xf2ad33,
  metal = 0x272735;
// One instanced draw for all static objects with the same material and geometry.
function batch(
  key,
  geometry,
  material,
  x,
  y,
  z,
  w,
  h,
  d,
  ry = 0,
  rx = 0,
  rz = 0,
) {
  if (key === "coconut")
    key += ":" + Math.round(x / 54) + ":" + Math.round(z / 54);
  if (!batches.has(key))
    batches.set(key, { geometry, material: material(), items: [] });
  point.position.set(x, y, z);
  point.scale.set(w, h, d);
  point.rotation.set(rx, ry, rz, "YXZ");
  point.updateMatrix();
  batches.get(key).items.push(point.matrix.clone());
}
function cube(color, x, y, z, w, h, d, lit = false, ry = 0, rx = 0, rz = 0) {
  batch(
    lit ? "lit" : "paint",
    geo,
    () =>
      lit
        ? new T.MeshBasicMaterial({ toneMapped: false })
        : new T.MeshStandardMaterial({ roughness: 0.62 }),
    x,
    y,
    z,
    w,
    h,
    d,
    ry,
    rx,
    rz,
  );
  const group = batches.get(lit ? "lit" : "paint");
  (group.colors ??= []).push(color);
}
function flush() {
  for (const { geometry, material, items, colors } of batches.values()) {
    const m = new T.InstancedMesh(geometry, material, items.length);
    items.forEach((matrix, i) => m.setMatrixAt(i, matrix));
    if (colors) {
      const c = new T.Color();
      colors.forEach((n, i) => m.setColorAt(i, c.set(n)));
    }
    if (material.map === towerMap) masonry(material);
    if (geometry === palm) {
      surface(material, "palm", false);
      m.computeBoundingSphere();
      palmsByBlock.push(m);
    }
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    scene.add(m);
  }
  batches.clear();
}
const glow = canvas(128, 128, (c) => {
  const grad = c.createRadialGradient(64, 64, 1, 64, 64, 64);
  for (const [offset, a] of [
    [0, 1],
    [0.13, 0.55],
    [0.4, 0.14],
    [1, 0],
  ])
    grad.addColorStop(offset, "rgba(255,255,255," + a + ")");
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
});
export function halo(parent, color, x, y, z, size) {
  const m = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      color,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  );
  m.scale.set(size, size, 1);
  m.position.set(x, y, z);
  parent.add(m);
  if (parent === scene) staticGlows.push(m);
  return m;
}
// Curved trunk and cut palm leaflets, baked once for the entire promenade.
function palmMesh() {
  const vertices = [],
    colors = [];
  function tri(a, b, c, color) {
    vertices.push(...a, ...b, ...c);
    let col = new T.Color(color);
    for (let i = 0; i < 3; i++) colors.push(col.r, col.g, col.b);
  }
  function ring(i, j) {
    const a = (j * Math.PI) / 5,
      r = 0.14 + 0.095 * (1 - i / 44) + 0.016 * (i % 2);
    return [
      Math.sin(i * 0.045) * 0.73 + r * Math.cos(a),
      i * 0.21,
      Math.sin(a) * r,
    ];
  }
  for (let i = 0; i < 44; i++)
    for (let j = 0; j < 10; j++) {
      const a = ring(i, j),
        b = ring(i, j + 1),
        c = ring(i + 1, j + 1),
        d = ring(i + 1, j),
        col = [0x694735, 0x524237, 0x785849][i % 3];
      tri(a, b, c, col);
      tri(a, c, d, col);
    }
  for (let leaf = 0; leaf < 18; leaf++) {
    const ang = leaf * 2.4,
      l = 2.6 + rng() * 1.65,
      rise = leaf * 0.235 - 1.4;
    function v(t, s = 0, drop = 0) {
      const r = t * l;
      return [
        0.67 + r * Math.cos(ang) - s * Math.sin(ang),
        9.22 + rise * t + Math.sin(t * Math.PI) * 1.16 - drop,
        r * Math.sin(ang) + s * Math.cos(ang),
      ];
    }
    for (let j = 0; j < 16; j++) {
      const t = j / 16,
        tip = t + 0.064;
      tri(v(t, -0.044), v(t, 0.044), v(tip), 0x658240);
      for (const side of [-1, 1]) {
        const w = (0.1 + 0.54 * Math.sin(Math.PI * t ** 0.8)) * side;
        const c = [0x365524, 0x254729, 0x506226, 0x545f23, 0x203e29][
          Math.floor(rng() * 5)
        ];
        tri(v(t), v(tip), v(t + 0.115, w, 0.28 + rng() * 0.36), c);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
const palm = palmMesh();
// Use fewer trunk rings and leaflets past the next intersection.
export const distantPalm = (() => {
  const p = palm.attributes.position,
    idx = [];
  for (let i = 0; i < 44; i += 4)
    for (let j = 0; j < 10; j++) {
      const a = (i * 10 + j) * 6,
        b = ((i + 3) * 10 + j) * 6;
      idx.push(a, a + 1, b + 2, a, b + 2, b + 5);
    }
  for (let i = 44 * 60; i < p.count; i += 9) {
    idx.push(i, i + 1, i + 2);
    if ((i - 44 * 60) % 27 === 0)
      idx.push(i + 3, i + 4, i + 5, i + 6, i + 7, i + 8);
  }
  const g = new T.BufferGeometry();
  for (const [key, attr] of Object.entries(palm.attributes))
    g.setAttribute(key, attr);
  g.setIndex(idx);
  return g;
})();
function palms(x, z) {
  const s = 0.93 + rng() * 0.62;
  batch(
    "coconut",
    palm,
    () =>
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
    x,
    0.13,
    z,
    s,
    s,
    s,
    rng() * 6.28,
  );
  solid(x, 1.75, z, 0.42, 3.5, 0.42);
  cube(0x403633, x, 0.17, z, 1.23, 0.04, 1.23);
}
const paving = canvas(512, 512, (c) => {
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      c.fillStyle = "#938f89";
      c.fillRect(i * 64, j * 64, 64, 64);
      c.fillStyle = "hsl(24,12%," + (61 + 2 * rng()) + "%)";
      c.fillRect(i * 64, j * 64, 63, 63);
    }
  for (let i = 0; i < 32000; i++) {
    c.fillStyle = "rgba(41,24,26,.10)";
    c.fillRect(rng() * 512, rng() * 512, 1, 1);
  }
});
paving.wrapS = paving.wrapT = T.RepeatWrapping;
paving.repeat.set(4, 4);
paving.anisotropy = 4;
function sidewalk(x, z, w, d) {
  batch(
    "paving",
    geo,
    () =>
      new T.MeshStandardMaterial({
        ...wallMaps,
        map: paving,
        normalScale: new T.Vector2(0.18, 0.18),
        roughness: 0.78,
      }),
    x,
    0.065,
    z,
    w,
    0.16,
    d,
  );
  solid(x, 0.065, z, w, 0.16, d);
}
function lane(x, z, along) {
  const mark = (a, b, w, d, col) =>
    cube(
      col,
      x + (along ? a : b),
      0.013,
      z + (along ? b : a),
      along ? w : d,
      0.012,
      along ? d : w,
    );
  for (const s of [-1, 1]) {
    mark(0.135 * s, 0, 0.094, 81, yellow);
    mark(s * 8.2, 0, 0.135, 81, white);
    for (let t = -38; t <= 38; t += 7) mark(s * 4.12, t, 0.14, 3.55, white);
    for (let j = -8; j <= 8; j++) mark(j, s * 42, 0.56, 2.55, white);
    mark(s * 4, s * 39.7, 8, 0.36, white);
  }
}
const signColors = ["#ff5698", "#52faff", "#ffc074"];
function sign(text, x, y, z, rot, w, h, index, vert = false) {
  const color = signColors[index % 3],
    map = canvas(vert ? 160 : 1024, vert ? 1024 : 160, (c, sw, sh) => {
      c.fillStyle = "#171e2d";
      c.fillRect(0, 0, sw, sh);
      c.shadowColor = color;
      c.shadowBlur = 21;
      c.fillStyle = color;
      c.strokeStyle = color;
      c.lineWidth = 6;
      c.strokeRect(6, 6, sw - 12, sh - 12);
      c.font = "bold 94px Arial";
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (let j = 0; j < 2; j++)
        if (vert)
          Array.from(text).forEach((letter, i) =>
            c.fillText(letter, 80, 105 + (i * 810) / (text.length - 1)),
          );
        else c.fillText(text, 512, 85, 956);
    });
  const m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map,
      color: new T.Color(1.78, 1.52, 1.72),
      side: T.DoubleSide,
      toneMapped: false,
    }),
  );
  m.position.set(x, y, z);
  m.rotation.y = rot;
  scene.add(m);
}
function trafficLight(x, z, side) {
  const X = x + side * 9.9,
    Z = z + side * 10.3;
  if (X > 115 && Math.abs(Z + 216) < 12) return;
  solid(X, 3.16, Z, 0.23, 6.3, 0.23);
  cube(metal, X, 3.16, Z, 0.17, 6.3, 0.17);
  cube(metal, x + side * 5.8, 6.17, Z, 8.35, 0.13, 0.15);
  for (const dx of [2, 6]) {
    cube(metal, x + side * dx, 5.82, Z, 1.34, 0.53, 0.4);
    for (let i = -1; i < 2; i++)
      cube(
        i === 1 ? 0x24ffbc : 0x502f2a,
        x + side * dx + i * 0.41,
        5.82,
        Z,
        0.28,
        0.28,
        0.44,
        i === 1,
      );
    if (x === 0)
      halo(scene, 0x24ffbc, x + side * dx + 0.41, 5.82, Z + 0.26, 1.2);
  }
}
// Layered storefront glazing, lit shelves, transoms and inset doors.
function store(index) {
  const tex = canvas(1536, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#272233");
    g.addColorStop(0.42, ["#76767d", "#72685d", "#525877"][index]);
    g.addColorStop(1, "#211d32");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 12; j++) {
      const x = j * 128;
      c.fillStyle = "#272637";
      c.fillRect(x + 18, 76, 90, 142);
      for (let row = 0; row < 4; row++) {
        for (let i = 0; i < 10; i++) {
          c.fillStyle = ["#604344", "#ae7761", "#d49d5f", "#303447", "#702a2b"][
            Math.floor(rng() * 5)
          ];
          c.fillRect(x + 22 + i * 8, 91 + row * 31 + rng() * 9, 6, 18);
        }
        c.fillStyle = "#c58a57";
        c.fillRect(x + 17, 109 + row * 31, 94, 3);
      }
      c.fillStyle = "rgba(19,29,44,.53)";
      c.fillRect(x, 0, 128, h);
      c.fillStyle = "#292630";
      c.fillRect(x, 0, 8, h);
      c.fillRect(x, 46, 128, 6);
      c.fillStyle = "#898584";
      c.fillRect(x, 0, 2, h);
      c.shadowBlur = 18;
      c.shadowColor = "#ffab44";
      c.fillStyle = "#ffc683";
      c.fillRect(x + 22, 29, 84, 4);
      c.shadowBlur = 0;
      if (j % 4 === 2) {
        c.strokeStyle = "#aa8b68";
        c.lineWidth = 4;
        c.strokeRect(x + 7, 56, 116, 190);
        c.fillRect(x + 99, 138, 4, 29);
      }
      c.fillStyle = "#383039";
      c.fillRect(x, 224, 128, 32);
      for (let q = 0; q < 3; q++) {
        c.fillStyle = "rgba(238,232,214,.035)";
        c.fillRect(x + 22 * q, 4, 15 + rng() * 40, h);
      }
    }
  });
  return new T.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xe6a880,
    metalness: 0.52,
    roughness: 0.18,
  });
}
const shops = [0, 1, 2].map(store);
const towerMap = canvas(512, 1024, (c) => {
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 12; x++) {
      const w = 512 / 12;
      c.fillStyle = "#9894a2";
      c.fillRect(x * w, y * 32, w, 32);
      const g = c.createLinearGradient(0, y * 32, 0, y * 32 + 30);
      const lit = rng() < 0.15;
      g.addColorStop(0, lit ? "#d77748" : "#2e405c");
      g.addColorStop(1, lit ? "#ffdfa2" : "#537c91");
      c.fillStyle = g;
      c.fillRect(x * w + 1, y * 32 + 2, w - 2, 26);
      c.fillStyle = "#293340";
      c.fillRect(x * w, y * 32 + 25, w, 3);
    }
});
function tower(x, z, h, w) {
  batch(
    "tower",
    geo,
    () =>
      new T.MeshStandardMaterial({
        map: towerMap,
        roughness: 0.37,
        metalness: 0.22,
        emissiveMap: towerMap,
        emissive: 0x68422e,
      }),
    x,
    h / 2,
    z,
    w,
    h,
    w,
  );
  solid(x, h * 0.5, z, w, h, w);
  cube(0x828087, x, h + 1, z, w * 0.8, 2, w * 0.68);
  cube(0xff9789, x, h + 0.08, z, w + 0.4, 0.22, w + 0.4, true);
  if (h > 100) cube(metal, x, h + 6, z, 0.4, 12, 0.4);
}
// Extract the separate buildings by their centres in the original GLB coordinates.
// Bake imported transforms, retain UVs and PBR maps, merge per material.
function modules(root) {
  const bounds = [
    [-11, 3, 11, 18],
    [-9, 0, -6, 7],
    [-19, -13, -14, 0],
    [-19, -13, 6, 18],
    [-10, -2, -20, -9],
    [-2, 7, -21, -9],
    [6, 15, -4, 5],
  ];
  const parts = bounds.map(() => new Map());
  root.traverse((n) => {
    if (
      !n.isMesh ||
      !(
        /_([5-9]|1[789]|20)$/.test(n.material.name) ||
        n.material.name.endsWith("048_0")
      )
    )
      return;
    const p = new T.Box3().setFromObject(n).getCenter(new V());
    const index = bounds.findIndex(
      ([a, b, c, d]) => p.x >= a && p.x < b && p.z >= c && p.z < d,
    );
    if (index < 0) return;
    const g = n.geometry.clone().applyMatrix4(n.matrixWorld);
    for (const key of Object.keys(g.attributes))
      if (!["position", "normal", "uv"].includes(key)) g.deleteAttribute(key);
    if (!parts[index].has(n.material)) parts[index].set(n.material, []);
    parts[index].get(n.material).push(g);
  });
  return parts.map((part) => {
    const group = new T.Group();
    for (const [mat, geos] of part) {
      surface(mat, "facade", !!geos[0].attributes.uv);
      masonry(mat);
      const m = new T.Mesh(mergeGeometries(geos), mat);
      m.receiveShadow = m.castShadow = true;
      group.add(m);
    }
    const b = new T.Box3().setFromObject(group),
      size = b.getSize(new V()),
      center = b.getCenter(new V());
    for (const m of group.children)
      m.geometry.translate(-center.x, -b.min.y, -center.z);
    return { group, size };
  });
}
const lod = [];
function place(prefab, x, z, w, d, rot, lift = 0) {
  const { group, size } = prefab;
  if (!group.children.length) return;
  const m = group.clone();
  m.rotation.y = rot;
  m.scale.set(w / size.x, 3.6, d / size.z);
  m.position.set(x, 0.14 + lift, z);
  scene.add(m);
  m.updateMatrixWorld(true);
  m.traverse((n) => {
    n.matrixAutoUpdate = false;
    n.matrixWorldAutoUpdate = false;
  });
  const h = size.y * 3.6;
  solid(x, h / 2 + lift, z, d, h + 0.28, w);
  const proxy = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ map: towerMap, color: 0xbdb3c0 }),
  );
  proxy.position.set(x, h / 2 + lift, z);
  proxy.scale.set(d, h, w);
  scene.add(proxy);
  lod.push({ m, proxy });
}
export function details(p) {
  interiors(p);
  for (const glow of staticGlows)
    glow.visible =
      glow.position.distanceToSquared(p) <
      [70, 108, 170, 280][quality.level] ** 2;
  for (const m of palmsByBlock) {
    const dist = m.boundingSphere.center.distanceToSquared(p);
    m.visible = dist < [112, 165, 234, 400][quality.level] ** 2;
    m.geometry =
      dist < [26, 44, 76, 150][quality.level] ** 2 ? palm : distantPalm;
  }
  for (const { m, proxy } of lod) {
    const dist = m.position.distanceToSquared(p);
    m.visible = dist < [50, 64, 83, 112][quality.level] ** 2;
    proxy.visible =
      !m.visible && dist < [310, 370, 475, 635][quality.level] ** 2;
    if (m.visible)
      for (const n of m.children) {
        if (!n.userData.original) n.userData.original = n.geometry;
        const original = n.userData.original;
        n.geometry =
          dist > [23, 38, 60, 98][quality.level] ** 2
            ? reduced(original)
            : original;
        n.castShadow = dist < 34 ** 2;
      }
  }
}
export async function build() {
  const types = modules(await raw(assets.city));
  // Avoid running the synchronous simplifier when a block enters the camera.
  for (const { group } of types)
    for (const m of group.children) reduced(m.geometry);
  const names = [
    "OCEAN DRIVE",
    "CAFÉ  AZUL",
    "PALM CLUB",
    "LUNA  BAR",
    "MARINA",
    "SUNDOWN",
  ];
  for (const x of streets) {
    for (const z of crossings) {
      trafficLight(x, z, 1);
      trafficLight(x, z, -1);
      if (z < 216) lane(x, z + 54, true);
      if (x < 108) lane(x + 54, z, false);
    }
  }
  for (const x of [-270, -162, -54, 54, 162])
    for (const z of [-270, -162, -54, 54, 162, 270]) {
      const edge = x === 162;
      if (!edge) sidewalk(x, z, 90, 90);
      if (edge) {
        if (Math.abs(z) < 215) sidewalk(121, z, 8, 90);
        continue;
      }
      const centre = Math.abs(x) === 54 && Math.abs(z) < 216;
      tower(x, z, 48 + rng() * 86, 29 + rng() * 5);
      for (const s of [-1, 1]) {
        const X = x + 45 * s,
          rot = (s * Math.PI) / 2;
        for (let i = -1; i <= 1; i++) {
          const Z = z + i * 27;
          const index = centre
            ? Math.abs(
                Math.floor(x / 27) + Math.round(z / 54) + i + (s > 0 ? 1 : 0),
              ) % 7
            : 4;
          const venue = centre ? shopIndex(X, Z) : -1;
          if (venue !== -1) {
            place(types[index], X - 17 * s, Z, 26.7, 21, rot, 4.55);
            storefront(venue);
            continue;
          }
          if (centre) place(types[index], X - 17 * s, Z, 26.7, 21, rot);
          else tower(X - 18 * s, Z, 27 + rng() * 58, 24);
          if (centre) {
            // Street level arcades, illuminated marquees, fabric awnings.
            solid(X - 6.3 * s, 2.1, Z, 1.55, 4, 25.5);
            cube(0x31343a, X - 6.3 * s, 2.1, Z, 1.55, 4, 25.5);
            batch(
              "shop" + i,
              geo,
              () => shops[i + 1],
              X - 5.42 * s,
              1.87,
              Z,
              0.13,
              3.48,
              25.55,
            );
            for (const off of [-10, -5, 0, 5, 10]) {
              cube(0x9a8878, X - 5.18 * s, 1.9, Z + off, 0.53, 3.55, 0.33);
              cube(
                0xffd5a1,
                X - 4.86 * s,
                2.77,
                Z + off,
                0.15,
                0.47,
                0.21,
                true,
              );
            }
            if (Math.abs(X) < 15)
              for (const off of [-6, 6]) {
                const a = X - 3.7 * s,
                  b = Z + off;
                cube(0x9b7361, a, 0.41, b, 0.84, 0.56, 2.8);
                cube(0x263b23, a, 0.84, b, 0.81, 0.41, 2.69);
                solid(a, 0.5, b, 0.85, 0.84, 2.8);
              }
            cube(
              i === 0 ? 0x0f737f : 0x933555,
              X - 4.9 * s,
              3.56,
              Z,
              1.8,
              0.22,
              23,
              false,
              0,
              0,
              -s * 0.23,
            );
            cube(
              i === 0 ? 0x46ffff : 0xff608d,
              X - 4 * s,
              3.39,
              Z,
              0.06,
              0.068,
              23,
              true,
            );
            if (Math.abs(X) < 15) {
              const id = (s > 0 ? 0 : 3) + i + 1;
              sign(names[id], X - 4.15 * s, 4.42, Z, rot, 12, 1.62, id);
              if (i !== 0)
                sign(
                  i < 0 ? "HOTEL" : "VISTA",
                  X - 3.57 * s,
                  9.25,
                  Z + 5.8,
                  0,
                  1.45,
                  8.1,
                  id,
                  true,
                );
            }
          }
        }
        for (let i = -2; i <= 2; i++) {
          const Z = z + i * 17,
            Xp = X - 1.16 * s;
          if (centre || Math.abs(X) === 99) palms(Xp, Z);
          if (i % 2 === 0) {
            solid(Xp, 3.72, Z + 4, 0.21, 7.4, 0.21);
            cube(metal, Xp, 3.72, Z + 4, 0.114, 7.4, 0.114);
            cube(metal, Xp + s * 1.27, 7.28, Z + 4, 2.67, 0.114, 0.1);
            cube(0xffedbe, Xp + s * 2.58, 7.18, Z + 4, 1.14, 0.14, 0.3, true);
            if (Math.abs(X) < 20)
              halo(scene, 0xff9748, Xp + s * 2.58, 7.1, Z + 4, 2.7);
          }
        }
      }
    }
  for (const [x, h, w] of [
    [-62, 144, 37],
    [-24, 77, 26],
    [35, 82, 26],
    [72, 153, 32],
  ])
    tower(x, -304, h, w);
  for (let z = -252; z < 277; z += 18)
    if (crossings.every((c) => Math.abs(z - c) > 11)) palms(119, z);
  for (const x of [-10.7, 10.7])
    for (let z = -216; z < 216; z += 36) {
      for (let j = 0; j < 2; j++) {
        const pts = Array.from(
          { length: 11 },
          (_, i) =>
            new V(
              x + j * 0.29,
              7.32 - 0.76 * Math.sin((i * Math.PI) / 10),
              z + i * 3.6,
            ),
        );
        for (let k = 1; k < pts.length; k++) wires.push(pts[k - 1], pts[k]);
      }
    }
  // Open boulevards lead directly to the expanded districts. The quay
  // edge has visible low barriers except at the airport viaduct.
  for (const [z, d] of [
    [-412, 374],
    [0, 414],
    [412, 374],
  ]) {
    cube(metal, 124.6, 0.18, z, 0.36, 0.36, d);
    solid(124.6, 0.18, z, 0.36, 0.36, d);
  }
  for (const side of [-1, 1]) {
    for (const x of [-216, -108, 0]) {
      for (let i = 0; i < 3; i++) lane(x, side * (270 + 108 * i), true);
    }
    for (const z of [324, 432, 540])
      for (const x of [-162, -54]) lane(x, side * z, false);
    for (const x of [-270, -162, -54]) {
      for (const z of [378, 486]) {
        sidewalk(x, z * side, 86, 86);
        const base = side < 0 ? 30 : 14;
        for (const dx of [-21, 18])
          for (const dz of [-19, 17]) {
            const h =
              base +
              (Math.abs(x + 13 * dx + z * 11 + dz * 4) % (side < 0 ? 78 : 28));
            tower(x + dx, side * z + dz, h, 25);
          }
        for (const dz of [-31, 0, 30]) palms(x + 40, side * z + dz);
      }
    }
  }
  scene.add(
    new T.LineSegments(
      new T.BufferGeometry().setFromPoints(wires),
      new T.LineBasicMaterial({ color: 0x302127 }),
    ),
  );
  wires.length = 0;
  // Keep the on-ramp merge clear of the landscaped approach.
  for (const side of [-1, 1]) {
    for (let z = 315; z < 598; z += 21) palms(123.5, side * z);
    for (let z = 331; z < 565; z += 14) {
      if (rampX(z + 7) < 70) {
        cube(0x506a43, 85, 0.02, side * z, 14, 0.09, 14);
        palms(89, side * z);
      }
      if (rampX(z - 7) > 40) {
        cube(0x687748, 23, 0.02, side * z, 16, 0.09, 14);
        palms(18, side * z);
      }
    }
    tower(58, side * 365, 63, 21);
    tower(62, side * 398, 36, 16);
    tower(47, side * 517, 53, 23);
    tower(56, side * 551, 81, 21);
  }
  flush();
}
