import { T, V, canvas, solid, scene } from "./core.js";

// Local +Z faces the boulevard. Reuse the street-level pavement for the
// physical floor. Storefronts replace an entire closed shop collider.
const venues = [
  {
    west: true,
    z: 27,
    title: "CAFÉ AZUL",
    line: "ESPRESSO   /   PANADERIA",
    wall: 0x154d53,
    light: 0x69feec,
    items: ["CORTADO     3", "FLAT WHITE     4", "PAN DULCE     3"],
  },
  {
    west: false,
    z: 81,
    title: "SUNDOWN",
    line: "MUSIC   /   COCKTAILS",
    wall: 0x39213e,
    light: 0xff7c98,
    items: ["SUNSET CLUB", "FRI    22   —   04", "ROOFTOP FM"],
  },
  {
    west: false,
    z: -27,
    title: "PALMA",
    line: "FRESH MARKET   /   24 H",
    wall: 0x284e35,
    light: 0xffcd6a,
    items: ["PANTRY", "FRUIT   +   VEG", "DRINKS"],
  },
];
const rooms = [];
const cube = new T.BoxGeometry(),
  tube = new T.CylinderGeometry(0.5, 0.5, 1, 16);
const dome = new T.SphereGeometry(0.5, 12, 8);
const plane = new T.PlaneGeometry();
const dark = 0x161d26,
  brass = 0xb58245,
  cream = 0xf2dfb0,
  white = 0xffffff;
let palette, glass;
function atlas() {
  // A single texture covers wood, glazed tile, terrazzo, murals and signs.
  // Paint the pools of pendant light into the floor to avoid extra live lights.
  const tex = canvas(2048, 1024, (c) => {
    let seed = 22;
    function rand() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const fill = (x, y, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    const text = (x, y, msg, size, col, max = 475) => {
      c.font = "900 " + size + "px Segoe UI";
      c.fillStyle = col;
      c.textAlign = "center";
      c.fillText(msg, x, y, max);
    };
    function circle(x, y, r, col) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = col;
      c.fill();
    }
    fill(0, 0, 2048, 1024, "#fff");
    for (let t = 1; t < 16; t++) {
      c.save();
      c.translate((t % 4) * 512, Math.floor(t / 4) * 256);
      c.beginPath();
      c.rect(0, 0, 512, 256);
      c.clip();
      if (t === 1) {
        fill(0, 0, 512, 256, "#562917");
        for (let i = 0; i < 16; i++) {
          fill(0, 16 * i, 512, 15, "hsl(25 51% " + (37 + rand() * 22) + "%)");
          for (let k = 0; k < 42; k++)
            fill(
              rand() * 510,
              i * 16 + rand() * 14,
              rand() * 167,
              rand() * 2,
              "#3212092a",
            );
        }
      } else if (t === 2 || t === 4) {
        fill(0, 0, 512, 256, t === 2 ? "#a59689" : "#4f4f58");
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 4; j++)
            fill(i * 64, j * 64, 63, 63, t === 2 ? "#e7d5bf" : "#bbbaba");
        for (let i = 0; i < 16000; i++)
          fill(
            rand() * 512,
            rand() * 256,
            rand() * 2,
            rand() * 2,
            rand() < 0.5 ? "#17090333" : "#fff9cf60",
          );
      } else if (t === 3) {
        fill(0, 0, 512, 256, "#6f6866");
        for (let j = 0; j < 12; j++)
          for (let i = -1; i < 8; i++) {
            const x = (i + (j % 2) * 0.5) * 64,
              y = j * 22;
            fill(x, y, 62, 20, "hsl(165 13% " + (65 + rand() * 17) + "%)");
            fill(x, y, 62, 2, "#ffffff66");
            fill(x, y + 18, 62, 2, "#0000003d");
          }
      } else if (t === 5) {
        for (let k = 0; k < 512; k += 3) fill(k, 0, 1, 256, "#482f2866");
        for (let k = 0; k < 256; k += 3) fill(0, k, 512, 1, "#301f3844");
      } else if (t < 15) {
        const i = (t - 6) % 3,
          shop = venues[i],
          accent = "#" + shop.light.toString(16);
        fill(0, 0, 512, 256, "#" + shop.wall.toString(16));
        if (t < 9) {
          fill(18, 17, 476, 3, accent);
          fill(18, 234, 476, 3, accent);
          text(256, 133, shop.title, 91, "#fffadc");
          text(256, 197, shop.line, 26, accent);
        } else if (t < 12) {
          if (i === 0) {
            // Coffee house roundel surrounded by roasted beans.
            for (let k = 0; k < 72; k++) {
              const x = rand() * 512,
                y = rand() * 256;
              if (Math.abs(x - 256) < 124) continue;
              c.save();
              c.translate(x, y);
              c.rotate(rand() * 3.14);
              c.scale(1, 0.6);
              circle(0, 0, 13, "#af8851");
              fill(-10, -1, 20, 2, "#13262b");
              c.restore();
            }
            circle(256, 128, 116, "#9bcdbd");
            circle(256, 128, 108, "#0e3e43");
            text(256, 119, "CAFÉ", 54, "#ffd294");
            text(256, 183, "AZUL", 71, "#f0e0b6", 192);
          } else if (i === 2) {
            // Print-style citrus poster.
            for (let k = 0; k < 3; k++) {
              let x = 61 + k * 174,
                y = 59 + 133 * (k % 2);
              circle(x, y, 99, "#c56b22");
              circle(x, y, 91, "#ffefae");
              circle(x, y, 83, "#ffad3f");
              for (let j = 0; j < 10; j++) {
                c.save();
                c.translate(x, y);
                c.rotate(j * 0.628);
                fill(-2, 0, 4, 83, "#ffefae");
                c.restore();
              }
            }
            fill(0, 82, 512, 101, "#122f21");
            text(256, 156, "PALMA  /  24H", 65, "#ffeb96");
          } else {
            // Layered sunset mural behind the counter.
            circle(255, 130, 107, accent);
            for (let j = 0; j < 4; j++) {
              c.fillStyle = ["#d97056", "#943e59", "#492f4c", "#171f33"][j];
              c.beginPath();
              c.moveTo(0, 256);
              for (let x = 0; x <= 512; x += 2)
                c.lineTo(
                  x,
                  130 +
                    j * 29 +
                    Math.sin(x * 0.026 + j * 2) * 21 +
                    Math.cos(x * 0.015) * 15,
                );
              c.lineTo(512, 256);
              c.fill();
            }
            for (const x of [70, 104, 429]) {
              c.save();
              c.translate(x, 60 + rand() * 69);
              c.rotate((rand() - 0.5) * 0.52);
              fill(-3, 0, 6, 260, "#141827");
              for (let k = 0; k < 8; k++) {
                c.rotate(Math.PI / 4);
                c.beginPath();
                c.moveTo(0, 0);
                c.quadraticCurveTo(34, -31, 66, 5);
                c.quadraticCurveTo(39, -8, 0, 0);
                c.fillStyle = "#141827";
                c.fill();
              }
              c.restore();
            }
          }
        } else {
          fill(5, 5, 502, 246, "#112029");
          shop.items.forEach((m, j) =>
            text(256, 67 + 72 * j, m, 41, j === 1 ? accent : "#fffddd"),
          );
        }
      }
      if (t === 1 || t === 2) {
        const pool = c.createRadialGradient(256, 126, 33, 256, 126, 253);
        pool.addColorStop(0, "#ffe8b62f");
        pool.addColorStop(0.56, "#60322014");
        pool.addColorStop(1, "#210b193c");
        fill(0, 0, 512, 256, pool);
      }
      c.restore();
    }
  });
  tex.anisotropy = 2;
  return new T.MeshStandardMaterial({
    map: tex,
    vertexColors: true,
    roughness: 0.64,
    metalness: 0.07,
    emissiveMap: tex,
    emissive: 0x15151a,
  });
}
// Bake all static transforms and atlas UVs once into a few batches per shop.
class Group {
  constructor() {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }
  add(g, x, y, z, w, h, d, color, tile = 0, angle = 0, bright = false) {
    const mat = new T.Matrix4()
      .makeRotationY(angle)
      .scale(new V(w, h, d))
      .setPosition(x, y, z);
    const normal = new T.Matrix3().getNormalMatrix(mat);
    const c = new T.Color(color),
      v = new V(),
      n = new V(),
      from = this.p.length / 3;
    const a = g.attributes;
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(mat);
      n.fromBufferAttribute(a.normal, i).applyMatrix3(normal);
      this.p.push(v.x, v.y, v.z);
      this.n.push(n.x, n.y, n.z);
      const ao = bright ? 1.9 : 0.5 + 0.5 * Math.min(1, v.y * 0.85);
      this.col.push(c.r * ao, c.g * ao, c.b * ao);
      this.uv.push(
        ((tile % 4) + 0.008 + 0.984 * a.uv.getX(i)) * 0.25,
        1 - (Math.floor(tile / 4) + 0.016 + 0.968 * (1 - a.uv.getY(i))) * 0.25,
      );
    }
    for (const j of g.index.array) this.idx.push(j + from);
  }
  mesh(parent, material, shadow) {
    const g = new T.BufferGeometry();
    for (const [key, data] of [
      ["position", this.p],
      ["normal", this.n],
      ["color", this.col],
      ["uv", this.uv],
    ])
      g.setAttribute(
        key,
        new T.Float32BufferAttribute(data, key === "uv" ? 2 : 3),
      );
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    const m = new T.Mesh(g, material);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
}
export function shopIndex(X, z) {
  return Math.abs(X) === 9
    ? venues.findIndex((a) => a.west === X < 0 && a.z === z)
    : -1;
}
export function interiors(p) {
  for (const room of rooms) {
    const dist = room.root.position.distanceToSquared(p);
    room.root.visible = dist < 180 ** 2;
    room.details.visible = dist < 49 ** 2;
    room.shell.castShadow = dist < 36 ** 2;
  }
}
export function storefront(index) {
  const { west, z, wall, light } = venues[index],
    side = west ? 1 : -1;
  palette ??= atlas();
  glass ??= new T.MeshStandardMaterial({
    color: 0x91d9ee,
    opacity: 0.23,
    transparent: true,
    depthWrite: false,
    roughness: 0.12,
    metalness: 0.6,
  });
  const root = new T.Group(),
    detail = new T.Group();
  root.name = venues[index].title;
  root.position.set(-side * 14.45, 0.145, z);
  root.rotation.y = (side * Math.PI) / 2;
  root.add(detail);
  scene.add(root);
  const shell = new Group(),
    clear = new Group(),
    trim = new Group(),
    neon = new Group();
  const collision = (x, y, d, w, h, l) =>
    solid(root.position.x - side * d, y + 0.145, z - side * x, l, h, w);
  let group = shell;
  function block(x, y, d, w, h, l, c, t = 0, physical = false) {
    group.add(cube, x, y, -d, w, h, l, c, t);
    if (physical) collision(x, y, d, w, h, l);
  }
  function disc(x, y, d, w, h, c) {
    group.add(tube, x, y, -d, w, h, w, c);
  }
  function shine(x, y, d, w, h, l, c) {
    neon.add(cube, x, y, -d, w, h, l, c, 0, 0, true);
  }
  function poster(x, y, d, w, h, t, rot = 0) {
    neon.add(plane, x, y, -d, w, h, 1, white, t, rot, true);
  }
  // Full-height walls, glazed panels and two open pocket doors. A single
  // hidden collider per display window prevents walking through the glass.
  for (const sign of [-1, 1]) {
    block(sign * 13.14, 2.31, 10.92, 0.29, 4.62, 22.1, wall, 3, true);
    block(sign * 7.45, 0.24, 0, 11.6, 0.48, 0.32, wall, 3);
    collision(sign * 7.45, 1.9, 0, 11.6, 3.8, 0.17);
    clear.add(cube, sign * 7.45, 2, 0, 11.55, 3.07, 0.05, white);
    for (let j = 0; j < 5; j++) {
      const x = sign * (1.64 + 2.88 * j);
      block(x, 1.93, 0, 0.15, 3.86, 0.31, dark);
      block(x, 2.01, -0.16, 0.043, 3.7, 0.04, brass);
    }
    block(sign * 7.45, 2.96, -0.06, 11.62, 0.087, 0.13, brass);
    block(sign * 7.45, 1.24, -0.042, 11.62, 0.055, 0.065, cream);
    block(sign * 1.66, 1.65, -0.24, 0.13, 3.3, 0.15, brass);
    shine(sign * 1.65, 1.61, -0.33, 0.045, 3.18, 0.04, light);
    block(sign * 2.53, 1.64, -0.2, 1.67, 0.09, 0.07, brass);
    block(sign * 1.96, 1.22, -0.32, 0.057, 0.54, 0.052, cream);
  }
  block(0, 3.87, 0, 26.57, 1.2, 0.49, wall, 3, true);
  block(0, 4.44, 10.7, 26.57, 0.31, 22.8, cream, 4, true);
  block(0, 2.23, 21.8, 26.57, 4.45, 0.24, dark, 3, true);
  block(0, 3.41, -0.56, 26.56, 0.24, 2.03, wall);
  shine(0, 3.38, -1.59, 26.55, 0.053, 0.07, light);
  block(0, 4.32, -1.47, 7.5, 2.02, 0.25, dark);
  poster(0, 4.32, -1.61, 7.32, 1.94, index + 6);
  for (const s of [-1, 1]) {
    block(s * 8.45, 4.09, -0.28, 8.32, 0.15, 0.35, brass);
    shine(s * 8.45, 4.09, -0.47, 8.25, 0.06, 0.07, light);
  }
  // Warm light pools, scuffed tile and walnut joins are baked per floor patch.
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 6; j++) {
      const x = -11 + i * 4.4,
        d = 1.83 + j * 3.64;
      const tone = index === 1 ? 0x846b7c : index === 0 ? 0xe5bf9e : 0xcddbb8;
      block(x, 0.002, d, 4.4, 0.005, 3.64, tone, index === 1 ? 1 : 2);
    }
  block(0, 0.006, 1.21, 3.24, 0.008, 1.73, wall, 5);
  for (let i = -2; i <= 2; i++) {
    const x = i * 4.55;
    block(x, 4.17, 10.7, 0.26, 0.23, 21.4, wall, 1);
    for (const d of [3.6, 9.4, 15.8]) {
      block(x, 3.82, d, 0.031, 0.74, 0.031, brass);
      disc(x, 3.5, d, 0.68, 0.22, brass);
      neon.add(
        tube,
        x,
        3.36,
        -d,
        0.61,
        0.082,
        0.61,
        index === 1 ? light : 0xffe5b7,
        0,
        0,
        true,
      );
    }
  }
  group = trim;
  function plant(x, d) {
    disc(x, 0.32, d, 0.88, 0.64, wall);
    disc(x, 0.63, d, 0.94, 0.11, brass);
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4;
      group.add(
        dome,
        x + 0.24 * Math.cos(a),
        0.88 + 0.2 * Math.sin(i),
        -d + 0.24 * Math.sin(a),
        0.31,
        1.08,
        0.2,
        i % 2 ? 0x428a45 : 0x7dae57,
        0,
        a,
      );
    }
    collision(x, 0.54, d, 0.83, 1.08, 0.83);
  }
  for (const s of [-1, 1]) {
    plant(s * 2.42, 1.29);
    plant(s * 11.72, 9.35);
    plant(s * 9, 13.35);
    for (const d of [5, 14]) {
      block(s * 12.95, 2.4, d, 0.12, 2.76, 6.15, brass);
      poster(s * 12.87, 2.4, d, 5.91, 2.55, 9 + index, (-s * Math.PI) / 2);
    }
  }
  // The bar and back of house are deliberately set back from the doorway.
  block(0, 0.54, 12.8, 11.1, 1.08, 1.3, wall, 3, true);
  block(0, 1.11, 12.8, 11.41, 0.13, 1.5, cream, 2);
  shine(0, 1.02, 12.12, 11.21, 0.048, 0.035, light);
  if (index === 0)
    for (let i = -14; i <= 14; i++)
      block(i * 0.373, 0.54, 12.14, 0.044, 0.87, 0.042, brass);
  block(0, 2.09, 16, 13.07, 4.16, 0.37, wall, 1, true);
  poster(0, 2.68, 15.78, 5.48, 2.35, 9 + index);
  for (const s of [-1, 1]) {
    poster(s * 4.58, 2.68, 15.76, 3.05, 1.94, 12 + index);
    for (const k of [0, 1, 2]) {
      const y = 0.66 + k * 0.4;
      block(s * 4, y, 15.49, 4.13, 0.064, 0.54, brass);
      for (let i = 0; i < 12; i++)
        disc(
          s * (2.2 + i * 0.33),
          y + 0.165,
          15.42,
          0.16,
          0.3,
          [0x974d1c, 0x28705e, 0xf5c778, 0x8e354d][(i + k) % 4],
        );
    }
  }
  if (index === 1) {
    for (let j = -20; j <= 20; j++)
      shine(
        j * 0.25,
        0.45,
        12.127,
        0.084,
        0.2 + 0.5 * Math.sin(j * 0.62) ** 2,
        0.073,
        j % 3 === 0 ? 0xffbd71 : light,
      );
  } else if (index === 2) {
    for (const s of [-1, 1]) {
      block(s * 3, 0.46, 12.08, 4.21, 0.62, 0.18, 0x936443, 1);
      for (let row = 0; row < 3; row++)
        for (let j = 0; j < 13; j++) {
          group.add(
            dome,
            s * (1.19 + j * 0.3),
            0.57 + row * 0.24,
            -11.99,
            0.26,
            0.24,
            0.26,
            [0xc44630, 0xe59025, 0x8aa630][(j + row) % 3],
          );
        }
    }
  }
  // Register and espresso machine.
  block(-3.85, 1.31, 12.53, 0.45, 0.27, 0.32, dark);
  shine(-3.85, 1.34, 12.36, 0.38, 0.14, 0.02, 0x5af4ff);
  if (index === 0) {
    block(2.75, 1.47, 12.95, 1.3, 0.61, 0.67, dark);
    block(2.75, 1.74, 12.95, 1.34, 0.12, 0.71, brass);
    for (let i = 0; i < 4; i++)
      disc(2.28 + 0.31 * i, 1.87, 12.92, 0.18, 0.16, white);
  }
  for (const s of [-1, 1]) {
    if (index === 0) {
      for (const d of [3.2, 7.6])
        for (const x of [4.95, 9.25]) {
          const a = x * s;
          disc(a, 0.77, d, 1.65, 0.12, cream);
          disc(a, 0.38, d, 0.16, 0.71, brass);
          disc(a, 0.05, d, 0.78, 0.1, dark);
          disc(a, 0.93, d, 0.15, 0.2, wall);
          disc(a, 1.13, d, 0.33, 0.28, 0x73a653);
          for (const j of [-1, 1]) {
            const q = d + j * 1.15;
            block(a, 0.46, q, 0.71, 0.15, 0.67, wall, 5);
            block(a, 0.76, q + j * 0.29, 0.72, 0.66, 0.13, wall, 5);
            for (const k of [-1, 1])
              block(a + k * 0.22, 0.23, q, 0.08, 0.43, 0.4, brass);
          }
          collision(a, 0.42, d, 1.65, 0.84, 2.9);
        }
    } else if (index === 1) {
      for (const d of [3.6, 8.75]) {
        const a = 7.3 * s;
        block(a, 0.37, d, 7.41, 0.69, 1.29, 0x983853, 5, true);
        block(a, 0.88, d - 0.63, 7.41, 0.93, 0.31, 0x802440, 5);
        for (let k = -3; k <= 3; k++)
          block(
            a + k,
            0.79,
            d - 0.3,
            0.88,
            0.68,
            0.31,
            k % 3 ? 0xae4865 : 0xe28b5c,
            5,
          );
        block(a, 0.47, d + 1.8, 4, 0.11, 1.24, cream, 2, true);
        for (const k of [-1, 1])
          block(a + 1.55 * k, 0.22, d + 1.8, 0.09, 0.44, 1, brass);
        shine(a, 0.35, d + 0.63, 7.41, 0.044, 0.055, light);
      }
      for (const d of [4.5, 5.6, 6.7, 7.8])
        shine(s * 1.67, 0.014, d, 2.82, 0.01, 0.044, light);
    } else {
      for (const x of [4.3, 9.1]) {
        const a = s * x;
        block(a, 0.86, 6, 1.19, 1.72, 6.1, wall, 3, true);
        for (let row = 0; row < 4; row++) {
          const y = 0.17 + 0.42 * row;
          block(a, y, 6, 1.57, 0.076, 6.1, cream);
          for (let j = 0; j < 14; j++)
            for (const k of [-1, 1])
              block(
                a + k * 0.69,
                y + 0.19,
                3.3 + j * 0.41,
                0.23,
                0.3,
                0.33,
                [0xe74b3d, 0x95c557, 0xffbe46, 0x599aca, 0xe9864f][
                  (j + row) % 5
                ],
              );
        }
        block(a, 1.84, 6, 1.54, 0.17, 6.03, brass);
        shine(a, 1.73, 2.94, 1.57, 0.059, 0.055, light);
      }
    }
  }
  rooms.push({ root, details: detail, shell: shell.mesh(root, palette, true) });
  trim.mesh(detail, palette, false);
  clear.mesh(root, glass, false);
  neon.mesh(
    root,
    new T.MeshBasicMaterial({
      map: palette.map,
      vertexColors: true,
      toneMapped: false,
      side: T.DoubleSide,
    }),
    false,
  );
  root.updateMatrixWorld(true);
  root.traverse((n) => {
    n.matrixAutoUpdate = false;
    n.matrixWorldAutoUpdate = false;
  });
}
