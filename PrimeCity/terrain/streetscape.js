import { kerbs } from "./kerbs.js";
import { shops } from "./shops.js";
import { T, scene, canvas } from "../core.js";
import { batch } from "./highway.js";
import { distantPalm } from "../streets.js";

const messages = {
  tokyo: [
    "渋谷   109",
    "NEON    CLUB",
    "東京  ライブ",
    "夜の街",
    "PRIME ● FM",
    "コーヒー",
    "NIGHT RUN",
    "CITY  24",
  ],
  paris: [
    "BRASSERIE",
    "HOTEL  SEINE",
    "CAFÉ  RIVE",
    "LIBRAIRIE",
    "BOULANGERIE",
    "MAISON",
    "LES FLEURS",
    "LE MÉTRO",
  ],
  dubai: [
    "DOWNTOWN",
    "THE  MALL",
    "PEARL",
    "DUBAI  01",
    "SKYLINE",
    "MARINA",
    "MIRAGE",
    "BURJ  PLAZA",
  ],
};
export function streetLife(city, data) {
  const { id, x, z } = city;
  const { box, finish } = batch(),
    positions = [],
    uv = [];
  const neon = id === "tokyo",
    palace = id === "paris";
  const atlas = canvas(512, 1024, (c) => {
    const inks = neon
      ? ["#cd1547", "#1c4cd8", "#fa462a", "#7130bc"]
      : palace
        ? ["#3c1716", "#21413b", "#183040", "#7b3124"]
        : ["#22486b", "#213641", "#b7884e", "#192b37"];
    for (let i = 0; i < 8; i++) {
      c.fillStyle = inks[i % 4];
      c.fillRect(0, i * 128, 512, 128);
      c.fillStyle = "#fff2cf";
      c.strokeStyle = c.fillStyle;
      c.lineWidth = 3;
      c.strokeRect(9, i * 128 + 9, 494, 110);
      c.textAlign = "center";
      c.font = "bold 58px Segoe UI, sans-serif";
      c.fillText(messages[id][i], 256, i * 128 + 85, 454);
    }
  });
  for (const [i, [height, pts]] of data.buildings.entries()) {
    if (Math.hypot(...pts[0]) > 395) continue;
    for (let j = 0; j < pts.length; j++) {
      const [a, b] = pts[j],
        [c, d] = pts[(j + 1) % pts.length],
        len = Math.hypot(a - c, b - d);
      if (shops[id].some((v) => v.lot === i && v.edge === j)) continue;
      if (len < 7 || (!neon && (i + j) % 2)) continue;
      const u = (c - a) / len,
        v = (d - b) / len,
        mx = x + (a + c) / 2 + v * 0.18,
        mz = z + (b + d) / 2 - u * 0.18;
      const width = Math.min(len * 0.84, neon ? 14 : 8);
      for (let k = 0; k < (neon && len > 10 ? 3 : 1); k++) {
        const h = k ? 6 + 5 * k : 3.3;
        if (h + width * 0.25 > height) break;
        for (const [s, t] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [0, 0],
          [1, 1],
          [1, 0],
        ]) {
          positions.push(
            mx + (s - 0.5) * width * u,
            h + t * width * 0.25,
            mz + (s - 0.5) * width * v,
          );
          uv.push(1 - s, 1 - (((i + j + k) % 8) + 1 - t) / 8);
        }
      }
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  const displays = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({ map: atlas, toneMapped: false }),
  );
  scene.add(displays);
  const trees = [];
  const clear = kerbs(data.roads, data.buildings, x, z);
  for (const [, w, points] of data.roads) {
    if (w < 7) continue;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [c, d] = points[i],
        dist = Math.hypot(c - a, d - b);
      if (dist < 9 || Math.hypot(a, b) > 430) continue;
      for (let t = dist < 26 ? dist * 0.5 : 9; t < dist - 3; t += 25) {
        const u = (c - a) / dist,
          v = (d - b) / dist;
        for (const s of [-1, 1]) {
          const px = x + a + t * u + s * v * (w / 2 + 1.22),
            pz = z + b + t * v - s * u * (w / 2 + 1.22);
          if (
            shops[id].some((door) => {
              const dx = px - x - door.x,
                dz = pz - z - door.z;
              return (
                Math.abs(dx * Math.cos(door.yaw) - dz * Math.sin(door.yaw)) <
                  4.9 &&
                Math.abs(dx * Math.sin(door.yaw) + dz * Math.cos(door.yaw)) < 9
              );
            })
          )
            continue;
          if (neon && Math.hypot(px - x, pz - z) < 19) continue;
          const lamp = s === 1 && dist > 14;
          if (!lamp && neon && dist <= 30) continue;
          if (!clear.reserve(px, pz, lamp)) continue;
          if (lamp) {
            box(px, 3, pz, 0.13, 6, 0.13, 0x323b43);
            box(px, 6, pz, 0.57, 0.32, 0.57, 0xffedb2, 0, true);
            box(px, 6.23, pz, 0.68, 0.14, 0.68, 0x1b2e3b);
            if (neon) box(px, 3.9, pz, 0.23, 2, 0.23, 0xff3768, 0, true);
          } else trees.push([px, pz]);
        }
      }
    }
  }
  finish();
  const dummy = new T.Object3D();
  const foliage = new T.InstancedMesh(
    palace ? new T.IcosahedronGeometry(1, 1) : distantPalm,
    new T.MeshStandardMaterial({ vertexColors: !palace }),
    trees.length,
  );
  const trunks = batch();
  trees.forEach(([u, v], i) => {
    dummy.position.set(u, palace ? 4.6 : 0, v);
    dummy.rotation.y = i * 9;
    if (palace) {
      trunks.box(u, 1.8, v, 0.34, 3.6, 0.34, 0x503c29);
      dummy.scale.set(2, 2.25 + 0.4 * Math.cos(i), 1.85);
      foliage.setColorAt(i, new T.Color([0x698239, 0x526d32, 0x809543][i % 3]));
    } else dummy.scale.setScalar(0.78 + 0.19 * Math.cos(i));
    dummy.updateMatrix();
    foliage.setMatrixAt(i, dummy.matrix);
  });
  trunks.finish();
  foliage.computeBoundingSphere();
  scene.add(foliage);
  return clear.vertices;
}
