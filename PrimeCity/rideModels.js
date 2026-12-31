import { T, V, model, scene } from "./core.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
// Build rigid details in local metres and batch by material. Moving parts
// keep their own transforms. All four vehicles point along negative Z.
const ivory = 0xf4e8ca,
  ink = 0x16202c,
  teal = 0x088291,
  amber = 0xff892c,
  glass = 0x204457;
function shape(parent, geo, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      color,
      transparent: color === glass,
      opacity: color === glass ? 0.22 : 1,
      depthWrite: color !== glass,
      roughness: color === glass ? 0.14 : 0.47,
      metalness: 0.32,
    }),
  );
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const cube = (g, c, x, y, z, a, b, d, ...rot) =>
  shape(g, new T.BoxGeometry(a, b, d), c, x, y, z, ...rot);
const tube = (g, c, x, y, z, a, b, d, ...rot) =>
  shape(g, new T.CylinderGeometry(a, b, d, 16), c, x, y, z, ...rot);
function batch(g) {
  const groups = new Map();
  for (const n of g.children.slice()) {
    if (!n.isMesh) continue;
    n.updateMatrix();
    const col = n.material.color.getHex();
    if (!groups.has(col)) groups.set(col, []);
    groups.get(col).push(n.geometry.clone().applyMatrix4(n.matrix));
    n.removeFromParent();
  }
  for (const [col, parts] of groups)
    shape(g, mergeGeometries(parts), col, 0, 0, 0);
}
function child(g, x, y, z) {
  const o = new T.Group();
  g.add(o);
  o.position.set(x, y, z);
  return o;
}
export function panzer() {
  const g = new T.Group(),
    olive = 0x5b6040,
    plate = 0x87845b,
    iron = 0x333732;
  cube(g, olive, 0, 1, 0, 2.98, 0.92, 5.58);
  cube(g, plate, 0, 1.42, -0.09, 3.22, 0.19, 5.45);
  cube(g, olive, 0, 1.1, -2.67, 2.83, 0.8, 1, -0.41);
  const rollers = [];
  for (const s of [-1, 1]) {
    cube(g, ink, s * 1.38, 0.58, 0, 0.62, 1.05, 5.46);
    for (let j = -3; j <= 3; j++) {
      const group = child(g, s * 1.72, 0.55, j * 0.736);
      rollers.push(group);
      tube(group, iron, 0, 0, 0, 0.36, 0.36, 0.15, 0, 0, Math.PI / 2);
      tube(group, plate, s * 0.09, 0, 0, 0.24, 0.24, 0.12, 0, 0, Math.PI / 2);
      cube(group, iron, s * 0.16, 0, 0, 0.04, 0.09, 0.35);
    }
    for (let i = 0; i < 26; i++)
      cube(g, iron, s * 1.4, 0.085, i * 0.205 - 2.6, 0.74, 0.145, 0.138);
    for (let j = -2; j <= 2; j++)
      cube(g, olive, s * 1.7, 1.19, j * 1.04, 0.18, 0.52, 0.98);
    tube(g, iron, s * 0.86, 1.6, 2.39, 0.19, 0.19, 0.93, Math.PI / 2);
    cube(g, ivory, s * 1.22, 1.43, -2.82, 0.35, 0.16, 0.16);
  }
  const turret = child(g, 0, 1.52, -0.21);
  tube(turret, olive, 0, 0.35, 0, 1.05, 1.37, 0.78);
  tube(turret, plate, -0.49, 0.88, 0.08, 0.4, 0.46, 0.22);
  tube(turret, iron, -0.49, 1.02, 0.08, 0.28, 0.32, 0.1);
  cube(turret, olive, 0, 0.46, -0.97, 0.72, 0.55, 0.7);
  tube(turret, plate, 0, 0.51, -2.62, 0.117, 0.14, 3.3, Math.PI / 2);
  tube(turret, iron, 0, 0.51, -4.2, 0.185, 0.18, 0.41, Math.PI / 2);
  cube(turret, ink, 0.49, 0.83, -0.42, 0.36, 0.19, 0.25);
  tube(turret, ink, 0.71, 1.37, 0.54, 0.012, 0.03, 1.8);
  for (let i = -2; i <= 2; i++)
    cube(g, iron, 0, 1.55, 1.5 + i * 0.15, 1.4, 0.06, 0.08);
  batch(g);
  batch(turret);
  return { g, turret, rollers };
}
export function launch() {
  const g = new T.Group();
  // Layered hull flares outward from the keel and tapers toward the bow.
  for (const [color, y, h, r] of [
    [ink, 0.14, 0.85, 1.32],
    [teal, 0.68, 0.25, 1.44],
    [ivory, 0.88, 0.19, 1.48],
  ]) {
    const hull = tube(g, color, 0, y, 0, r, r * 0.85, h);
    hull.scale.z = 3.15;
  }
  cube(g, ivory, 0, 1.28, 0.27, 2.24, 0.73, 4.35);
  cube(g, glass, 0, 1.99, 0.53, 1.96, 0.94, 2.21);
  cube(g, ivory, 0, 2.53, 0.51, 2.28, 0.14, 2.62);
  cube(g, teal, 0, 2.67, 0.47, 1.87, 0.17, 1.95);
  for (const s of [-1, 1]) {
    for (let i = -1; i <= 1; i++)
      cube(g, ivory, s * 0.995, 2, 0.53 + i * 1.06, 0.082, 1, 0.083);
    for (let i = -3; i <= 3; i++)
      tube(g, ink, s * 1.19, 1.27, i * 0.8, 0.027, 0.032, 0.67);
    cube(g, ivory, s * 1.19, 1.6, 0, 0.055, 0.052, 4.85);
    cube(g, ink, s * 0.53, 0.88, 3.74, 0.63, 1.08, 0.86, 0.16);
  }
  tube(g, ivory, 0, 3, 1, 0.04, 0.07, 1.35);
  cube(g, ink, 0, 3.59, 1, 1.12, 0.14, 0.23);
  batch(g);
  return { g };
}
export function plane() {
  const g = new T.Group(),
    blue = 0x165697;
  tube(g, ivory, 0, 1.3, 0, 0.27, 0.79, 7.36, Math.PI / 2);
  tube(g, blue, 0, 1.3, -3.71, 0.72, 0.78, 0.42, Math.PI / 2);
  const canopy = shape(g, new T.SphereGeometry(1, 20, 10), glass, 0, 1.75, -1);
  canopy.scale.set(0.57, 0.58, 1.48);
  for (const s of [-1, 1]) {
    cube(
      g,
      ivory,
      s * 3.12,
      1.28,
      -0.46,
      6.36,
      0.16,
      1.6,
      0,
      -s * 0.087,
      s * 0.057,
    );
    cube(
      g,
      amber,
      s * 6,
      1.47,
      -0.21,
      0.78,
      0.18,
      1.59,
      0,
      -s * 0.087,
      s * 0.057,
    );
    cube(g, blue, s * 1.19, 1.47, 3.03, 2.6, 0.13, 0.84, 0, -s * 0.2);
    cube(g, ink, s * 1.09, 0.72, -0.76, 0.085, 0.94, 0.09);
    tube(g, ink, s * 1.09, 0.28, -0.76, 0.28, 0.28, 0.18, 0, 0, Math.PI / 2);
    cube(g, blue, s * 0.41, 1.3, 1.63, 0.11, 0.18, 2.97, 0, s * 0.071);
  }
  cube(g, amber, 0, 2.09, 3.16, 0.14, 1.62, 1, 0.36);
  tube(g, ink, 0, 0.32, 2.71, 0.21, 0.21, 0.13, 0, 0, Math.PI / 2);
  cube(g, ink, 0, 0.83, 2.71, 0.09, 1.1, 0.1);
  const prop = child(g, 0, 1.29, -4);
  for (let i = 0; i < 3; i++)
    cube(
      prop,
      ink,
      -0.55 * Math.sin(i * 2.094),
      0.55 * Math.cos(i * 2.094),
      0,
      0.13,
      1.1,
      0.07,
      0,
      0,
      i * 2.094,
    );
  tube(prop, amber, 0, 0, -0.14, 0.19, 0.25, 0.36, Math.PI / 2);
  batch(g);
  batch(prop);
  return { g, prop };
}
export function airfield() {
  const g = new T.Group();
  scene.add(g);
  cube(g, 0x454754, 194, -0.44, 0, 26, 0.88, 400);
  for (const side of [-1, 1]) {
    cube(g, ivory, 194 + side * 11, 0.012, 0, 0.18, 0.018, 396);
    for (let i = -12; i <= 12; i++)
      cube(g, amber, 194 + side * 12, 0.14, i * 16, 0.38, 0.29, 0.4);
  }
  for (let i = -16; i <= 16; i++)
    cube(g, ivory, 194, 0.014, i * 11, 0.3, 0.015, 6);
  for (const z of [55, 101]) {
    cube(g, 0x986348, 128, 0.05, z, 7, 0.17, 3);
    for (const x of [126, 128, 131])
      for (const side of [-1, 1])
        cube(g, 0x674437, x, -0.65, z + side * 1.29, 0.22, 1.56, 0.22);
    for (let x = 125; x < 131.4; x += 0.38)
      cube(g, 0x604331, x, 0.137, z, 0.019, 0.008, 3);
    cube(g, teal, 123, 1.35, z, 0.25, 2.6, 0.23);
    cube(g, amber, 123, 2.71, z, 0.85, 0.53, 0.3);
  }
  batch(g);
  return g;
}
export async function bike() {
  const g = new T.Group(),
    m = await model("bajaj_pulsar_200fs_concept.glb", "x", 2.25);
  m.rotation.y = -Math.PI / 2;
  g.add(m);
  g.updateMatrixWorld(true);
  const tires = ["front", "rear"].map((side) => {
    const all = [];
    m.traverse((n) => {
      if (n.isMesh && n.name.toLowerCase().includes("wheel_" + side))
        all.push(n);
    });
    const b = new T.Box3();
    for (const n of all) b.expandByObject(n);
    const hub = new T.Group();
    hub.position.copy(b.getCenter(new V()));
    g.add(hub);
    for (const n of all) hub.attach(n);
    return hub;
  });
  // Correct the pitch and lean baked into the supplied display model.
  const line = tires[1].position.clone().sub(tires[0].position);
  const seat = m.getObjectByName("ini_kursi_Seat_0");
  const up = seat
    ? new T.Box3()
        .setFromObject(seat, true)
        .getCenter(new V())
        .sub(tires[1].position)
    : new V(0, 1, 0);
  const z = line.normalize(),
    x = up.cross(z).normalize(),
    y = z.clone().cross(x);
  g.quaternion
    .setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
    .invert();
  const carrier = new T.Group();
  carrier.add(g);
  carrier.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(g, true);
  g.position.y -= bounds.min.y;
  carrier.updateMatrixWorld(true);
  const center = tires[1]
    .getWorldPosition(new V())
    .lerp(tires[0].getWorldPosition(new V()), 0.5);
  g.position.x -= center.x;
  g.position.z -= center.z;
  carrier.updateMatrixWorld(true);
  const aligned = tires.map((w) => {
    const hub = new T.Group();
    hub.position.copy(w.getWorldPosition(new V()));
    carrier.add(hub);
    hub.attach(w);
    return hub;
  });
  return { g: carrier, tires: aligned };
}
// Small coasting freighter with a flared bow and aft wheelhouse.
export function freighter() {
  const g = new T.Group();
  for (const [y, h, col] of [
    [0, 1.4, 0xa64230],
    [1.35, 1.65, ink],
    [2.19, 0.18, ivory],
  ]) {
    cube(g, col, 0, y, 1.6, 7.6, h, 26);
    for (let n = 0; n < 7; n++)
      cube(g, col, 0, y, -11.73 - n * 0.67, 7.48 - n * 1.01, h, 0.7);
  }
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++)
        cube(
          g,
          [teal, 0xbf4c37, 0xe4b34f][(i + row + j) % 3],
          (i - 0.5) * 3.3,
          3.38 + j * 2.27,
          -8.5 + row * 6,
          3.19,
          2.21,
          5.8,
        );
  cube(g, ivory, 0, 5.3, 10, 6.9, 6.1, 6.1);
  cube(g, glass, 0, 8.6, 9.6, 7.25, 1.65, 5.8);
  cube(g, ivory, 0, 9.55, 9.6, 7.66, 0.25, 6.5);
  for (let i = -3; i <= 3; i++) cube(g, ivory, i, 8.6, 6.66, 0.13, 1.66, 0.16);
  for (const x of [-2.1, 2.1]) tube(g, ink, x, 9.3, 13, 0.53, 0.53, 4.3);
  tube(g, ivory, 0, 11, 10, 0.1, 0.18, 4);
  cube(g, ivory, 0, 12.8, 10, 4, 0.11, 0.24);
  batch(g);
  return { g, ship: true };
}
