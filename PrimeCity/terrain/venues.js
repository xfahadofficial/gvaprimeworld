import { T, scene, canvas } from "../core.js";
import { shops } from "./shops.js";
import { metros } from "./hubs.js";

const themes = {
  paris: [
    "Café Lumière",
    "Librairie Voltaire",
    "Maison des Arts",
    "Hôtel Étoile",
  ],
  dubai: ["Pearl Majlis", "Dune Gallery", "Saffron Coffee", "Oasis Suites"],
  tokyo: ["夜市 • Yoru Arcade", "Kissa Neon", "Sora Records", "灯 • Akari Bar"],
};
export const venues = metros.flatMap((c) =>
  shops[c.id].map((shop, i) => {
    const { yaw } = shop,
      x = c.x + shop.x,
      z = c.z + shop.z;
    const at = (u, v) => ({
      x: x + Math.cos(yaw) * u + Math.sin(yaw) * v,
      z: z - Math.sin(yaw) * u + Math.cos(yaw) * v,
      y: 0,
      yaw,
    });
    return {
      ...shop,
      x,
      z,
      id: c.id,
      index: i,
      name: c.name,
      label: themes[c.id][i],
      street: "Walk through the open entrance",
      start: at(3.2, 7),
      door: at(0, 5),
    };
  }),
);

// Coordinates in the shop frame. The entrance faces local +Z. One instance
// batch and one sign per room; only furniture large enough to block gets a hull.
const cube = new T.BoxGeometry(),
  unit = cube.toNonIndexed().attributes.position;
const finish = new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0.14 });
export function furnish(venue, rigid) {
  const { x, z, yaw, id, index, label } = venue,
    paris = id === "paris",
    tokyo = id === "tokyo";
  const wood = paris ? 0x623829 : tokyo ? 0x2c2037 : 0x885239;
  const wall = paris ? 0xe9d8bc : tokyo ? 0x364459 : 0xead2a2;
  const trim = paris ? 0xc99e57 : tokyo ? 0x30cfec : 0xe1ad51;
  const accent = paris ? 0x173e38 : tokyo ? 0xdb2864 : 0x1c6772;
  const pieces = [],
    collisions = [],
    basis = new T.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
  function box(u, y, v, w, h, d, col, solid = false) {
    const local = new T.Matrix4().makeScale(w, h, d).setPosition(u, y, v);
    pieces.push([local, col]);
    if (solid) {
      const pt = new T.Vector3();
      for (let i = 0; i < unit.count; i++) {
        pt.fromBufferAttribute(unit, i).applyMatrix4(local).applyMatrix4(basis);
        collisions.push(pt.x, pt.y, pt.z);
      }
    }
  }
  box(0, -0.09, -4.25, 9.6, 0.28, 8.5, wood, true);
  for (let j = 0; j < 18; j++)
    box(0, 0.053, -0.22 - j * 0.47, 9.6, 0.005, 0.014, 0x291e20);
  box(0, 3.35, -4.25, 9.6, 0.16, 8.5, wall, true);
  box(0, 1.64, -8.44, 9.6, 3.3, 0.18, wall, true);
  for (const s of [-1, 1]) {
    box(s * 4.74, 1.65, -4.25, 0.16, 3.3, 8.5, wall, true);
    box(s * 2.8, 1.6, -0.09, 3.88, 3.2, 0.12, wood);
    box(s * 0.91, 1.52, 0.08, 0.14, 3.04, 0.28, trim);
    box(s * 2.86, 1.62, 0.08, 3.72, 2.79, 0.14, accent);

    if (paris) {
      box(s * 2.86, 1.65, 0.17, 3.24, 2, 0.04, 0x253446);
      for (let j = 0; j < 4; j++)
        box(s * (1.31 + j * 1.02), 1.65, 0.2, 0.06, 2.1, 0.05, trim);
      box(s * 2.86, 2.25, 0.21, 3.28, 0.05, 0.05, trim);
      for (let j = 0; j < 10; j++) {
        box(
          s * (1.15 + j * 0.38),
          2.8,
          0.64,
          0.38,
          0.18,
          1.08,
          j % 2 ? 0xffecc6 : 0x8a2034,
        );
        box(
          s * (1.15 + j * 0.38),
          2.65,
          1.15,
          0.38,
          0.23,
          0.09,
          j % 2 ? 0xffecc6 : 0x8a2034,
        );
      }
      box(s * 2.86, 0.64, 0.32, 3.34, 0.18, 0.32, wood);
      for (let j = 0; j < 21; j++)
        box(
          s * (1.35 + j * 0.15),
          0.8 + 0.05 * (j % 3),
          0.35,
          0.16,
          0.18,
          0.17,
          j % 3 ? 0x2d6040 : 0xb42b35,
        );
    } else if (tokyo) {
      for (let j = 0; j < 13; j++)
        box(s * (1.12 + j * 0.29), 1.57, 0.17, 0.08, 2.65, 0.08, wood);
      for (let j = 0; j < 4; j++) {
        box(
          s * (1.65 + j * 0.81),
          2.51,
          0.26,
          0.74,
          0.72,
          0.06,
          j % 2 ? 0x1c293f : accent,
        );
        box(s * (1.65 + j * 0.81), 2.26, 0.3, 0.62, 0.05, 0.04, 0xffefd9);
      }
      box(s * 4.21, 1.22, 0.3, 0.56, 2.26, 0.13, 0x111122);
      for (let j = 0; j < 6; j++)
        box(
          s * 4.21,
          0.43 + j * 0.3,
          0.4,
          0.4,
          0.15,
          0.06,
          j % 2 ? trim : 0xff3260,
        );
    } else {
      for (let j = 0; j < 3; j++) {
        const mid = s * (1.65 + j * 1.18);
        box(mid, 1.42, 0.2, 1.08, 2.57, 0.08, 0x15363d);
        for (let k = -4; k <= 4; k++) {
          const h = 2.6 - Math.abs(k) * 0.13;
          box(mid + k * 0.113, h / 2 + 0.12, 0.26, 0.029, h, 0.055, trim);
          box(mid + k * 0.113, h + 0.13, 0.26, 0.127, 0.12, 0.08, trim);
        }
      }
    }
    // Inlaid wall panelling and inset lamps.
    for (let j = 0; j < 4; j++) {
      const mid = -1 - j * 2;
      box(s * 4.62, 1.64, mid, 0.08, 2.91, 1.87, wood);
      box(s * 4.56, 1.64, mid, 0.05, 2.61, 1.62, trim);
      box(s * 4.52, 1.64, mid, 0.05, 2.54, 1.55, accent);
      box(s * 4.43, 2, mid, 0.16, 0.56, 0.16, tokyo ? trim : 0xffd984);
    }

    for (let j = 0; j < 3; j++) {
      box(s * 2.7, 3.04, -1.5 - j * 2.6, 0.07, 0.5, 0.07, wood);
      box(s * 2.7, 2.82, -1.5 - j * 2.6, 0.64, 0.18, 0.54, 0xffdb86);
    }
  }
  box(0, 3.11, 0.38, 9.8, 0.16, 0.94, accent);
  box(0, 3.02, 0.83, 9.8, 0.05, 0.05, trim);
  box(0, 0.06, -4.6, 3.25, 0.014, 5.7, accent);
  for (const s of [-1, 1]) box(1.5 * s, 0.07, -4.6, 0.04, 0.012, 5.5, trim);
  box(0, 0.5, -6.7, 5.6, 1, 1.1, wood, true);
  box(0, 1.06, -6.7, 5.85, 0.14, 1.23, paris ? 0xf0e8d2 : trim);
  for (let i = 0; i < 19; i++)
    box(-2.7 + i * 0.3, 0.51, -6.13, 0.045, 0.92, 0.045, trim);
  for (let j = 0; j < 3; j++) {
    box(0, 1.35 + j * 0.55, -8.09, 6.8, 0.06, 0.42, wood);
    for (let i = 0; i < 21; i++)
      box(
        -3 + i * 0.3,
        1.56 + j * 0.55,
        -8.09,
        0.12,
        0.32 + (i % 3) * 0.035,
        0.14,
        [accent, trim, wood, 0x994131][(i + j) % 4],
      );
  }
  const theme = {
    tokyo: [0, 1, 2, 3],
    paris: [1, 2, 2, 3],
    dubai: [3, 2, 1, 3],
  }[id][index];
  for (const s of [-1, 1])
    for (let row = 0; row < 2; row++) {
      const u = s * 3.3,
        v = -1.85 - row * 2.45;
      if (theme === 0) {
        for (const dx of [-0.5, 0.5]) {
          box(u + dx, 1, v, 0.91, 2, 1.1, 0x151426, true);
          box(u + dx, 1.36, v + 0.57, 0.78, 0.68, 0.04, 0x3adaef);
          for (let j = 0; j < 6; j++)
            box(
              u + dx - 0.3 + j * 0.12,
              1.2 + (j % 3) * 0.13,
              v + 0.602,
              0.09,
              0.1,
              0.03,
              j % 2 ? accent : wood,
            );
          box(u + dx, 0.92, v + 0.62, 0.87, 0.12, 0.4, accent);
        }
      } else if (theme === 2) {
        box(u, 1.26, v, 1.9, 2.52, 0.55, wood, true);
        for (let k = 0; k < 5; k++) {
          box(u, 0.21 + 0.48 * k, v + 0.33, 1.9, 0.05, 0.23, trim);
          for (let j = 0; j < 11; j++)
            box(
              u - 0.8 + j * 0.16,
              0.41 + 0.48 * k,
              v + 0.31,
              0.14,
              0.31 + (j % 3) * 0.03,
              0.16,
              [accent, 0x994730, wall, 0x263644][(k + j) % 4],
            );
        }
      } else {
        box(u, 0.36, v, 0.16, 0.72, 0.16, wood);
        box(u, 0.76, v, 1.25, 0.09, 0.83, wall, true);
        for (const t of [-1, 1]) {
          box(
            u,
            0.24,
            v + 0.8 * t,
            theme === 3 ? 1.66 : 0.65,
            0.48,
            0.55,
            accent,
            true,
          );
          box(
            u,
            0.68,
            v + 1.07 * t,
            theme === 3 ? 1.66 : 0.65,
            0.55,
            0.14,
            accent,
          );
        }
        box(u, 0.9, v, 0.15, 0.2, 0.15, trim);
      }
    }

  for (const side of [-1, 1]) {
    for (let j = 0; j < 15; j++)
      box(side * 1.35, 0.075, -2.1 - j * 0.33, 0.13, 0.012, 0.16, trim);
    for (let j = 0; j < 4; j++)
      box(side * 3.38, 3.19, -1.3 - 1.8 * j, 2.64, 0.14, 0.14, wood);
  }
  for (let j = 0; j < 4; j++) {
    const u = -1.93 + 1.27 * j;
    box(u, 1.19, -6.55, 0.6, 0.08, 0.34, wood);
    box(u, 1.32, -6.55, 0.19, 0.21, 0.19, trim);
  }
  const group = new T.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  const batch = new T.InstancedMesh(cube, finish, pieces.length);
  pieces.forEach(([m, color], i) => {
    batch.setMatrixAt(i, m);
    batch.setColorAt(i, new T.Color(color));
  });
  group.add(batch);
  const map = canvas(768, 128, (c, w, h) => {
    c.fillStyle = "#" + accent.toString(16).padStart(6, "0");
    c.fillRect(0, 0, w, h);
    c.strokeStyle = c.fillStyle = "#fff0cb";
    c.lineWidth = 3;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.textAlign = "center";
    c.font = paris ? "italic bold 77px Georgia" : "bold 72px Arial";
    c.fillText(label, 384, 90, 710);
  });
  const sign = new T.Mesh(
    new T.PlaneGeometry(6, 1),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  sign.position.set(0, 3.67, 0.22);
  group.add(sign);

  if (tokyo) {
    const glyph = canvas(128, 512, (c, w, h) => {
      c.fillStyle = "#a30935";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff4bf";
      c.textAlign = "center";
      c.font = "bold 96px sans-serif";
      Array.from(
        ["ゲーム場", "珈琲茶屋", "音楽店街", "東京酒場"][index],
      ).forEach((t, j) => c.fillText(t, 64, 101 + j * 123));
    });
    const lit = new T.Mesh(
      new T.PlaneGeometry(1.34, 5.36),
      new T.MeshBasicMaterial({ map: glyph, toneMapped: false }),
    );
    lit.position.set(-4, 5.9, 0.58);
    group.add(lit);
  }
  const inside = sign.clone();
  inside.position.set(0, 2.52, -7.8);
  inside.scale.setScalar(0.63);
  group.add(inside);
  scene.add(group);
  rigid(collisions);
  rooms.push(group);
}
const rooms = [];
export function venueVisibility(p) {
  for (const group of rooms)
    group.visible = group.position.distanceToSquared(p) < 150 ** 2;
}
