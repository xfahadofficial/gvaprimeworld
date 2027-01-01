import { quality } from "./quality.js";
import { T, low } from "./core.js";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
await MeshoptSimplifier.ready;
// Share vertex buffers and keep an alternate index buffer. The original is
// restored before the driver takes possession or the mesh leaves the scene.
const distant = new WeakMap(),
  driving = new WeakMap();
export function lod(geometry, driver = false) {
  const levels = driver ? driving : distant;
  if (levels.has(geometry)) return levels.get(geometry);
  const p = geometry.attributes.position,
    idx = geometry.index;
  if (
    !idx ||
    idx.count < 450 ||
    p.isInterleavedBufferAttribute ||
    !(p.array instanceof Float32Array) ||
    !(idx.array instanceof Uint16Array || idx.array instanceof Uint32Array) ||
    !MeshoptSimplifier.supported
  )
    return geometry;
  const [indices] = MeshoptSimplifier.simplify(
    idx.array,
    p.array,
    3,
    Math.floor((idx.count * (driver ? 0.5 : 0.13)) / 3) * 3,
    driver ? 0.002 : 0.012,
    ["Permissive"],
  );
  const light = new T.BufferGeometry();
  for (const [k, v] of Object.entries(geometry.attributes))
    light.setAttribute(k, v);
  light.setIndex(new T.BufferAttribute(indices, 1));
  light.boundingSphere = geometry.boundingSphere;
  light.boundingBox = geometry.boundingBox;
  light.morphAttributes = geometry.morphAttributes;
  light.morphTargetsRelative = geometry.morphTargetsRelative;
  levels.set(geometry, light);
  return light;
}
const full = new WeakMap();
export function detail(root, far) {
  if (root.userData.distanceLOD === far) return;
  root.userData.distanceLOD = far;
  root.traverse((m) => {
    if (!m.isMesh || m.parent?.name === "SteeringRim") return;
    if (!full.has(m)) full.set(m, m.geometry);
    m.geometry = far ? lod(full.get(m), far === "driver") : full.get(m);
    m.castShadow = far !== true;
  });
}
export function updateLots(lots, p) {
  for (const { m } of lots) {
    const d = m.position.distanceToSquared(p);
    m.visible = d < [140, 155, 180, 210][quality.level] ** 2;
    if (m.visible) detail(m, d > (low ? 6 : 9) ** 2);
  }
}
