import { Mesh, Matrix4 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
// Bake only repeated rigid body parts. Leave animated subtrees, lamps,
// mirrored transforms, skinned meshes and transparent surfaces intact.
export function batchChassis(root, wheels = []) {
  root.updateMatrixWorld(true);
  const inverse = new Matrix4().copy(root.matrixWorld).invert(),
    groups = new Map();
  function visit(m) {
    if (wheels.includes(m.name) || m.isSkinnedMesh || !m.visible) return;
    if (!m.isMesh || m.children.length) {
      for (const child of m.children) visit(child);
      return;
    }
    const g = m.geometry;
    if (
      m.material.transparent ||
      g.morphAttributes.position ||
      m.matrixWorld.determinant() < 0 ||
      /light|glass/i.test(m.material.name)
    )
      return;
    const key =
      m.material.uuid + !!g.index + Object.keys(g.attributes).sort().join();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  visit(root);
  for (const list of groups.values()) {
    if (list.length < 3) continue;
    const parts = list.map((n) =>
      n.geometry
        .clone()
        .applyMatrix4(new Matrix4().multiplyMatrices(inverse, n.matrixWorld)),
    );
    const g = mergeGeometries(parts);
    if (!g) continue;
    const m = new Mesh(g, list[0].material);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    for (const original of list) original.removeFromParent();
  }
}
