import {
  Group,
  Vector3 as V,
  Bone,
  Skeleton,
  SkinnedMesh,
  BufferGeometry,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  MathUtils,
} from "three";
import { landmarks } from "../retarget.js";

// Extract only the driver's own forearm triangles before attaching equipment.
// The two local starter models have a flat T pose and no finger skeleton.
// Authored rigs instead use their elbow/wrist weights in the current pose.
export function driverHands(actor) {
  actor.updateMatrixWorld(true);
  const joints = landmarks(actor),
    rig = new Group();
  rig.name = actor.userData.source;
  const sources = [];
  actor.traverse((m) => {
    if (m.isSkinnedMesh) sources.push(m);
  });
  const scratch = new V();
  for (const side of [-1, 1]) {
    const i = +(side > 0),
      hand = joints["hand" + i],
      elbow = joints["elbow" + i];
    const origin = new V(),
      axis = new V(side, 0, 0),
      normal = new V(0, 1, 0);
    const weighted = hand && elbow;
    if (weighted) {
      elbow.getWorldPosition(origin);
      hand.getWorldPosition(axis).sub(origin).normalize();
      normal.set(side, 0, 0);
    }
    normal.addScaledVector(axis, -normal.dot(axis)).normalize();
    const across = new V().crossVectors(axis, normal).multiplyScalar(side);
    const avatar = actor.userData.source;
    const cartoon = avatar === "motu_patlu.glb",
      cape = avatar.includes("Midnight_Avenger");
    // The unrigged coat model has lowered arms. Trace its measured sleeve
    // centreline from elbow to knuckles, excluding the flared coat and props.
    if (cape) {
      origin.set(side < 0 ? -0.35 : 0.21, 1.15, side < 0 ? -0.03 : 0);
      axis.set(side * 0.045, -0.32, side < 0 ? -0.215 : -0.177).normalize();
      normal.set(side, 0, 0);
      normal.addScaledVector(axis, -normal.dot(axis)).normalize();
      across.crossVectors(axis, normal).multiplyScalar(side);
    }
    const sections = [];
    let tip = -Infinity;
    for (const m of sources) {
      const g = m.geometry,
        { position, skinIndex, skinWeight } = g.attributes;
      const allowed = new Set();
      if (weighted)
        elbow.traverse((b) => {
          if (b.isBone) allowed.add(m.skeleton.bones.indexOf(b));
        });
      const points = new Array(position.count);
      for (let k = 0; k < position.count; k++) {
        if (weighted) {
          let weight = 0;
          for (let j = 0; j < 4; j++)
            if (allowed.has(skinIndex.getComponent(k, j)))
              weight += skinWeight.getComponent(k, j);
          if (weight < 0.34) continue;
          m.getVertexPosition(k, scratch)
            .applyMatrix4(m.matrixWorld)
            .sub(origin);
        } else {
          scratch.fromBufferAttribute(position, k);
          if (cape) {
            scratch.sub(origin);
            if (
              scratch.dot(axis) > 0.41 ||
              Math.hypot(scratch.dot(normal), scratch.dot(across)) > 0.089
            )
              continue;
          } else if (
            side * scratch.x < 0.32 ||
            Math.abs(scratch.y - (cartoon ? 1.18 : 1.49)) >
              (cartoon ? 0.14 : 0.18)
          )
            continue;
        }
        const x = scratch.dot(axis);
        if (x < 0) continue;
        points[k] = [x, scratch.dot(normal), scratch.dot(across)];
        tip = Math.max(tip, x);
      }
      sections.push({ m, g, points });
    }
    if (!Number.isFinite(tip)) continue;
    const size = weighted
      ? Math.max(
          0.09,
          tip -
            elbow
              .getWorldPosition(scratch)
              .distanceTo(hand.getWorldPosition(new V())),
        )
      : cartoon
        ? 0.245
        : avatar.startsWith("lady_")
          ? 0.135
          : 0.182;
    const scale = MathUtils.clamp(0.175 / size, 0.45, 1.65);
    const bounds = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { points } of sections)
      for (const p of points) {
        if (!p || p[0] < tip - size * 0.72) continue;
        bounds[0] = Math.min(bounds[0], p[1]);
        bounds[1] = Math.max(bounds[1], p[1]);
        bounds[2] = Math.min(bounds[2], p[2]);
        bounds[3] = Math.max(bounds[3], p[2]);
      }
    const center = (bounds[0] + bounds[1]) / 2,
      mid = (bounds[2] + bounds[3]) / 2;
    const grip = new Bone(),
      sleeve = new Bone();
    rig.add(grip);
    grip.add(sleeve);
    const skeleton = new Skeleton([grip, sleeve]);
    grip.userData.side = side;
    grip.skeletonRef = skeleton;
    for (const { g, m, points } of sections) {
      const pos = [],
        indices = [],
        skin = [],
        weights = [],
        ids = [],
        map = new Map();
      function vertex(k) {
        if (map.has(k)) return map.get(k);
        const id = ids.length;
        ids.push(k);
        map.set(k, id);
        const [x, y, z] = points[k];
        const length = (x - tip) * scale + 0.096;
        const depth = (y - center) * scale;
        const width = (z - mid) * scale;
        // Bend the GLB fingers around the rim. Keep the wrist rigid while
        // progressively transferring the sleeve to the fixed elbow anchor.
        const curl = MathUtils.clamp((length + 0.036) / 0.041, -0.36, 3.16);
        const w = MathUtils.clamp((-length - 0.052) / 0.24, 0, 1);
        const bend =
          (MathUtils.smoothstep(-length, 0.028, 0.105) * Math.PI) / 2;
        const near = Math.min(0, length + 0.052);
        const radial = 0.043 + depth * Math.cos(bend);
        pos.push(
          side * (radial * Math.sin(curl) + width * Math.sin(bend)),
          -width * Math.cos(bend) + depth * Math.sin(bend),
          radial * Math.cos(curl) - near * 0.65,
        );
        skin.push(0, 1, 0, 0);
        weights.push(1 - w, w, 0, 0);
        return id;
      }
      const idx = g.index?.array;
      for (let n = 0; n < (idx?.length ?? points.length); n += 3) {
        const a = idx ? idx[n] : n,
          b = idx ? idx[n + 1] : n + 1,
          c = idx ? idx[n + 2] : n + 2;
        if (!points[a] || !points[b] || !points[c]) continue;
        indices.push(vertex(a), vertex(b), vertex(c));
      }
      if (!indices.length) continue;
      const out = new BufferGeometry();
      out.setIndex(indices);
      out.setAttribute("position", new Float32BufferAttribute(pos, 3));
      out.setAttribute("skinIndex", new Uint16BufferAttribute(skin, 4));
      out.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
      for (const key of ["uv", "uv1", "color"]) {
        const attr = g.attributes[key];
        if (!attr) continue;
        const data = [];
        for (const id of ids)
          for (let j = 0; j < attr.itemSize; j++)
            data.push(attr.getComponent(id, j));
        out.setAttribute(key, new Float32BufferAttribute(data, attr.itemSize));
      }
      out.computeVertexNormals();
      const mesh = new SkinnedMesh(out, m.material);
      mesh.name = (side < 0 ? "Left" : "Right") + " / " + rig.name;
      mesh.bind(skeleton, mesh.matrixWorld);
      mesh.frustumCulled = false;
      rig.add(mesh);
    }
  }
  rig.dispose = () => {
    rig.removeFromParent();
    rig.children.forEach((m) => {
      m.geometry?.dispose();
      if (m.isBone) m.skeletonRef.dispose();
    });
  };
  return rig;
}

const wrist = new V();
export function holdWheel(rig, wheel) {
  wheel.updateWorldMatrix(true, false);
  for (const grip of rig.children) {
    if (!grip.isBone) continue;
    const s = grip.userData.side;
    grip.position.set(0.21 * s, 0.03, 0).applyMatrix4(wheel.matrixWorld);
    grip.quaternion.copy(wheel.quaternion);
    // Offset the sleeve in grip space as the hand rises or falls.
    grip.updateMatrixWorld(true);
    grip.children[0].position
      .copy(grip.worldToLocal(wrist.set(s * 0.36, -0.76, -0.53)))
      .sub(wristOffset.set(-s * 0.015, 0, 0.196));
  }
}
const wristOffset = new V();
