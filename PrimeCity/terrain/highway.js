import { T, V, scene, world, R, canvas } from "../core.js";
import { sim } from "../physics/world.js";
import { at, length, grade, rampX } from "./route.js";
import { road } from "../weather.js";
const color = new T.Color(),
  tmp = new T.Object3D(),
  unit = new T.BoxGeometry(),
  panels = [];
const normal = new T.MeshStandardMaterial({ roughness: 0.49, metalness: 0.35 });
const light = new T.MeshBasicMaterial({ toneMapped: false });
const paint = new T.MeshStandardMaterial({
  map: road.material.map,
  roughness: 0.8,
  metalness: 0.05,
});
// Merge signs, gantries, guardrails and street lights into local batches.
// Adjacent districts share geometry but have independent culling bounds.
export function batch() {
  const groups = [[], []];
  function box(
    x,
    y,
    z,
    w,
    h,
    d,
    c,
    yaw = 0,
    lit = false,
    rz = 0,
    solid = false,
  ) {
    tmp.position.set(x, y, z);
    tmp.rotation.set(0, yaw, rz, "YXZ");
    tmp.scale.set(w, h, d);
    tmp.updateMatrix();
    groups[Number(lit)].push([tmp.matrix.clone(), c]);
    if (solid) {
      const half = new V(w / 2, h / 2, d / 2);
      sim.box(half, tmp.position, tmp.quaternion);
      world.createCollider(
        R.ColliderDesc.cuboid(half.x, half.y, half.z)
          .setTranslation(x, y, z)
          .setRotation(tmp.quaternion),
      );
    }
  }
  function finish() {
    groups.forEach((items, k) => {
      if (!items.length) return;
      const mesh = new T.InstancedMesh(unit, k ? light : normal, items.length);
      items.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, color.set(c));
      });
      mesh.receiveShadow = !k;
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      panels.push(mesh);
    });
  }
  return { box, finish };
}
export function board(text, sub, x, y, z, yaw, width = 12, h = 2.8) {
  const map = canvas(768, 160, (c, w, h) => {
    c.fillStyle = "#063f46";
    c.fillRect(0, 0, w, h);
    c.lineWidth = 5;
    c.strokeStyle = "#dae9cf";
    c.strokeRect(6, 6, w - 12, h - 12);
    c.textAlign = "center";
    c.fillStyle = "#fffef4";
    c.font = "bold 65px Arial";
    c.fillText(text, w / 2, 81, w - 54);
    c.fillStyle = "#ffda77";
    c.font = "bold 38px Arial";
    c.fillText(sub, w / 2, 132, w - 54);
  });
  const m = new T.Mesh(
    new T.PlaneGeometry(width, h),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  m.rotation.y = yaw;
  m.position.set(x, y, z);
  scene.add(m);
  m.geometry.computeBoundingSphere();
  panels.push(m);
}
export function cullRoads(p, range) {
  for (const m of panels) {
    const s = m.boundingSphere || m.geometry.boundingSphere;
    m.visible =
      (m.isInstancedMesh || m.userData.worldSpace
        ? s.center
        : m.position
      ).distanceToSquared(p) <
      (range + s.radius) ** 2;
  }
}
const asphalt = road.material.clone();
asphalt.color.setHex(0xa2a7b4);
asphalt.roughness = 0.89;
asphalt.normalScale.setScalar(0.11);
const stripes = new T.MeshBasicMaterial({ vertexColors: true });
function strip(path, count, span, ramp = false) {
  const base = [],
    lines = [],
    tints = [],
    uv = [];
  function quad(out, a, b, widthLo, widthHi, y) {
    const push = (p, d) => {
      let x = p.x + Math.cos(p.yaw) * d,
        z = p.z - Math.sin(p.yaw) * d;
      out.push(x, grade(x) + y, z);
    };
    push(a, widthLo);
    push(a, widthHi);
    push(b, widthHi);
    push(a, widthLo);
    push(b, widthHi);
    push(b, widthLo);
  }
  function line(a, b, d, w, c = 0xeae3d9) {
    quad(lines, a, b, d - w / 2, d + w / 2, 0.066);
    color.set(c);
    for (let i = 0; i < 6; i++) tints.push(color.r, color.g, color.b);
  }
  for (let i = 0; i < count; i++) {
    const a = path(i / count),
      b = path((i + 1) / count);
    if (!ramp && a.x > 101 && Math.abs(a.z) < 230) continue;
    quad(base, a, b, -span, span, 0.045);
    const v = i / 248,
      t = (i + 1) / 248;
    uv.push(0, v, 0.056, v, 0.056, t, 0, v, 0.056, t, 0, t);
    for (const side of [-1, 1]) {
      line(a, b, side * (span - 0.7), 0.22);
      line(a, b, side * 0.19, 0.15, 0xffc144);
      if (!ramp && i % 2 === 0) {
        line(a, b, side * 3.72, 0.18);
        line(a, b, side * 7.44, 0.18);
      }
    }
  }
  for (const [list, mat] of [
    [base, asphalt],
    [lines, stripes],
  ]) {
    if (!list.length) continue;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(list, 3));
    if (list === base) {
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
    } else g.setAttribute("color", new T.Float32BufferAttribute(tints, 3));
    const mesh = new T.Mesh(g, mat);
    mesh.userData.worldSpace = true;
    mesh.receiveShadow = list === base;
    mesh.matrixAutoUpdate = false;
    g.computeBoundingSphere();
    scene.add(mesh);
    panels.push(mesh);
  }
}
export function highway() {
  const segments = 20;
  for (let k = 0; k < segments; k++) {
    strip((t) => at((length * (k + t)) / segments), 48, 12);
    const { box, finish } = batch();
    for (let j = 0; j < 12; j++) {
      const s = ((k + j / 12) * length) / segments;
      const a = at(s),
        b = at(s + length / segments / 12),
        mid = at(s + length / segments / 24);
      if (mid.x > 100 && Math.abs(mid.z) < 296) continue;
      for (const side of [-1, 1]) {
        if (mid.x > 100 && side < 0 && Math.abs(mid.z) < 603) continue;
        if (mid.x < -800 && Math.abs(mid.z - 55) < 38) continue;
        const d = 12.5 * side;
        const x1 = a.x + Math.cos(a.yaw) * d,
          z1 = a.z - Math.sin(a.yaw) * d,
          x2 = b.x + Math.cos(b.yaw) * d,
          z2 = b.z - Math.sin(b.yaw) * d;
        const yaw = Math.atan2(z1 - z2, x2 - x1),
          sl = Math.hypot(z2 - z1, x2 - x1),
          bank = Math.atan2(grade(x2) - grade(x1), sl);
        const x = (x1 + x2) / 2,
          z = (z1 + z2) / 2;
        const tunnel = mid.x < -818 && mid.z < -225 && mid.z > -430;
        if (tunnel) {
          box(
            x,
            grade(x) + 3.85,
            z,
            sl + 0.16,
            7.7,
            0.8,
            0x434751,
            yaw,
            false,
            0,
            true,
          );
          box(
            x - side * Math.cos(mid.yaw),
            grade(x) + 6.7,
            z,
            sl - 0.55,
            0.18,
            0.35,
            0xffca72,
            yaw,
            true,
          );
          if (side === 1)
            box(
              mid.x,
              mid.y + 7.8,
              mid.z,
              sl + 0.14,
              1.1,
              26,
              0x444453,
              yaw,
              false,
              0,
              true,
            );
        } else {
          box(
            x,
            grade(x) + 0.58,
            z,
            sl + 0.15,
            1.16,
            0.38,
            0x8f9caa,
            yaw,
            false,
            bank,
            true,
          );
          box(x1, grade(x1) + 0.42, z1, 0.26, 0.92, 0.26, 0x4b5162);
          box(
            x1,
            grade(x1) + 1.19,
            z1,
            0.26,
            0.17,
            0.25,
            0xffc670,
            mid.yaw,
            true,
          );
          if (j % 3 === 0) {
            box(x1, grade(x1) + 4.5, z1, 0.18, 9, 0.18, 0x3a434f);
            const baseX = x1 - Math.cos(a.yaw) * side * 1.45,
              baseZ = z1 + Math.sin(a.yaw) * side * 1.45;
            box(baseX, grade(x1) + 9, baseZ, 3, 0.18, 0.21, 0x3a434f, a.yaw);
            box(
              baseX,
              grade(x1) + 8.86,
              baseZ,
              1.4,
              0.1,
              0.45,
              0xffebbe,
              a.yaw,
              true,
            );
          }
        }
      }
    }
    finish();
  }
  for (const side of [-1, 1]) {
    strip(
      (t) => {
        const z = 315 + 245 * t;
        return {
          x: rampX(z),
          z: side * z,
          yaw: Math.atan2(-rampX(z + 0.1) + rampX(z - 0.1), -0.2 * side),
        };
      },
      80,
      6.6,
      true,
    );
  }
  const { box, finish } = batch();
  for (const [s, title, sub] of [
    [0, "PACIFIC  01", "↑   4.59 KM   /   STREET RACE   ↑"],
    [155, "SIERRA WEST", "↖    MOUNTAIN PASS"],
    [1130, "TWIN RIDGE", "↑    TUNNEL   /   KEEP RIGHT"],
    [2310, "SOUTH BEACH", "↑    BAY TERMINAL"],
    [3270, "PRIME WORLD", "↑    AIRPORT   /   DOWNTOWN"],
  ]) {
    const p = at(s);
    for (const side of [-1, 1]) {
      const x = p.x + Math.cos(p.yaw) * side * 12.5,
        z = p.z - Math.sin(p.yaw) * side * 12.5;
      box(x, p.y + 4, z, 0.42, 8.6, 0.42, 0x344857, p.yaw, false, 0, true);
    }
    box(p.x, p.y + 7.8, p.z, 25, 0.42, 0.45, 0x384858, p.yaw);
    board(
      title,
      sub,
      p.x + 0.39 * Math.sin(p.yaw),
      p.y + 7.6,
      p.z + 0.39 * Math.cos(p.yaw),
      p.yaw,
      16,
      3.3,
    );
  }
  finish();
}
