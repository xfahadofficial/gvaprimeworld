import { surface, dress } from "./rendering/materials.js";
import { clone as cloneRig } from "three/addons/utils/SkeletonUtils.js";
import { animate } from "./motion.js";
import { T, V, model } from "./core.js";
import { assets } from "./config.js";
import { landmarks, retarget } from "./retarget.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
// These two local models have T-pose vertices but no skeleton. Build a light
// two-influence rig in metres. Authored rigs bypass this fitting step.
const templates = new Map(),
  skins = new Map();
// The two resident bodies back shared NPC and first-person meshes. Limit
// other cached bodies to those equipped on one of the two active leads.
export function retire(root, retained) {
  if (!root) return;
  root.removeFromParent();
  const file = root.userData.source;
  const pinned =
    file === "motu_patlu (1).glb" ||
    file === assets.player ||
    file === assets.police ||
    retained.some((m) => m.userData.source === file);
  const dispose = new Set();
  root.traverse((n) => {
    if (!n.isMesh) return;
    if (n.skeleton) dispose.add(n.skeleton);
    if (!pinned) dispose.add(n.geometry);
    if (!pinned || root.userData.fit === "procedural T-pose") {
      for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
        dispose.add(m);
        if (!pinned)
          for (const t of Object.values(m))
            if (t?.isTexture && !t.isRenderTargetTexture) dispose.add(t);
      }
    }
  });
  if (!pinned) {
    templates.delete(file);
    skins.delete(file + ":false:false");
  }
  for (const r of dispose) {
    r.dispose();
    if (r.isTexture) r.image?.close?.();
  }
}
export async function character(
  file,
  police = false,
  armsOnly = false,
  forward = "+Z",
) {
  const yaw =
    { "+X": Math.PI / 2, "-X": -Math.PI / 2, "-Z": 0, "+Z": Math.PI }[
      forward
    ] ?? Math.PI;
  if (!templates.has(file))
    templates.set(
      file,
      model(
        file,
        "y",
        1.84,
        file.startsWith("lady_dimitrescu") ? Math.PI / 2 : yaw,
      ),
    );
  try {
    const src = await templates.get(file);
    const root = fit(src, file, police, armsOnly);
    root.userData.source = file;
    return root;
  } catch (e) {
    templates.delete(file);
    throw e;
  }
}
function fit(src, file, police, armsOnly) {
  if (src.animations.length || src.getObjectByProperty("isSkinnedMesh", true)) {
    const copy = cloneRig(src);
    dress(copy, "skin");
    const mixer = new T.AnimationMixer(copy);
    const clip = (pattern) => src.animations.find((c) => pattern.test(c.name));
    const joints = landmarks(copy);
    if (joints.thigh0 && joints.thigh1 && !clip(/walk|run|jog|sprint/i)) {
      // Calibration poses and unnamed preview clips don't provide a gait.
      return retarget(copy, joints, procedural(null));
    }
    const idle = clip(/idle|stand/i) || src.animations[0];
    let prev;
    const grip = new T.Group();
    const bone = joints.hand1;
    if (bone) {
      bone.add(grip);
      grip.scale.setScalar(1 / Math.max(0.0001, bone.getWorldScale(new V()).x));
    } else {
      copy.add(grip);
      grip.position.set(0.29, 1.16, -0.43);
    }
    copy.grip = grip;
    copy.pose = (
      dt,
      speed,
      aim,
      kick,
      reload,
      jump,
      enter,
      low,
      pitch,
      state = {},
    ) => {
      const c =
        (state.driving && clip(/driv|seated|sitting/i)) ||
        (state.move && clip(new RegExp(state.move, "i"))) ||
        (jump && clip(/jump/i)) ||
        (reload && clip(/reload/i)) ||
        (aim && clip(/aim/i)) ||
        (speed > 3 && clip(/run|sprint/i)) ||
        (speed > 0.2 && clip(/walk/i)) ||
        idle;
      if (c) {
        const action = mixer.clipAction(c);
        if (prev !== action) {
          prev?.fadeOut(0.18);
          action.reset().fadeIn(0.18).play();
          prev = action;
        }
        mixer.update(dt);
      } else
        copy.position.y =
          0.012 * Math.sin(performance.now() * 0.006) * Math.min(1, speed);
    };
    copy.userData.fit = idle ? "authored clips" : "skin without clips";
    return copy;
  }
  return procedural(src, file, police, armsOnly);
}
function procedural(src, file, police, armsOnly) {
  src?.updateMatrixWorld(true);
  const root = new T.Group(),
    bones = [];
  function joint(parent, x, y, z, name) {
    const b = new T.Bone();
    b.position.set(x, y, z);
    b.name = name;
    parent.add(b);
    bones.push(b);
    return b;
  }
  const hips = joint(root, 0, 0.95, 0, "hips"),
    spine = joint(hips, 0, 0.15, 0, "spine");
  const arms = [],
    legs = [],
    knees = [],
    elbows = [];
  const shoulder = police ? 1.49 : 1.515;
  for (const s of [-1, 1]) {
    const a = joint(spine, 0.192 * s, shoulder - 1.1, 0.048, "arm" + s);
    arms.push(a);
    elbows.push(joint(a, s * 0.32, 0, 0, "elbow" + s));
    const thigh = joint(hips, 0.09 * s, -0.04, 0, "thigh" + s);
    legs.push(thigh);
    knees.push(joint(thigh, 0, -0.45, 0, "knee" + s));
  }
  const head = joint(spine, 0, 0.514, 0, "head"),
    feet = knees.map((k, i) => joint(k, 0, -0.37, 0, "ankle" + i));
  const socket = new T.Group();
  elbows[1].add(socket);
  socket.position.set(0.264, 0, 0);
  root.grip = socket;
  const params = {
    root,
    hips,
    spine,
    arms,
    elbows,
    legs,
    knees,
    socket,
    head,
    feet,
  };
  if (!src) return animate(params);
  const skeleton = new T.Skeleton(bones);
  root.updateMatrixWorld(true);
  skeleton.calculateInverses();
  const mats = new Map();
  // Build and weight each mesh once. Instances share immutable vertex buffers
  // and keep independent skeletons, pose state and clothing tints.
  const cacheKey = file + ":" + police + ":" + armsOnly;
  if (!skins.has(cacheKey)) {
    src.traverse((n) => {
      if (!n.isMesh) return;
      if (armsOnly) {
        const ext = new T.Box3().setFromObject(n);
        if (
          (!police && ext.min.y < 1.33) ||
          Math.max(Math.abs(ext.min.x), Math.abs(ext.max.x)) < 0.45
        )
          return;
      }
      const g = n.geometry.clone().applyMatrix4(n.matrixWorld);
      for (const key of Object.keys(g.attributes))
        if (!["normal", "position", "uv"].includes(key)) g.deleteAttribute(key);
      // Omit the upper sleeves in the near-camera pass to avoid shoulder clipping.
      if (armsOnly && g.index) {
        const p = g.attributes.position,
          idx = g.index.array,
          keep = [];
        for (let n = 0; n < idx.length; n += 3) {
          if (
            (!police ||
              [idx[n], idx[n + 1], idx[n + 2]].every(
                (i) => p.getY(i) > 1.32 && p.getY(i) < 1.68,
              )) &&
            Math.min(
              Math.abs(p.getX(idx[n])),
              Math.abs(p.getX(idx[n + 1])),
              Math.abs(p.getX(idx[n + 2])),
            ) > 0.32
          )
            keep.push(idx[n], idx[n + 1], idx[n + 2]);
        }
        if (!keep.length) return;
        g.setIndex(keep);
      }
      const p = g.attributes.position,
        indices = new Uint16Array(p.count * 4),
        weights = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          r = Math.abs(x),
          side = +(x > 0);
        let a = hips,
          b = spine,
          t = T.MathUtils.smoothstep(y, 1, 1.29);
        if (y > 1.57 && r < 0.14) {
          a = spine;
          b = head;
          t = T.MathUtils.smoothstep(y, 1.57, 1.68);
        } else if (y > 1.34 && y < 1.66 && r > 0.15) {
          a = spine;
          b = arms[side];
          t = T.MathUtils.smoothstep(r, 0.155, 0.251);
          if (r > 0.43) {
            a = b;
            b = elbows[side];
            t = T.MathUtils.smoothstep(r, 0.43, 0.58);
          }
        } else if (y < 1.01) {
          a = hips;
          b = legs[side];
          t = 1 - T.MathUtils.smoothstep(y, 0.79, 1.01);
          if (y < 0.56) {
            a = b;
            b = knees[side];
            t = 1 - T.MathUtils.smoothstep(y, 0.34, 0.56);
            if (y < 0.17) {
              a = b;
              b = feet[side];
              t = 1 - T.MathUtils.smoothstep(y, 0.065, 0.17);
            }
          }
        }
        indices[i * 4] = bones.indexOf(a);
        indices[i * 4 + 1] = bones.indexOf(b);
        weights[i * 4] = 1 - t;
        weights[i * 4 + 1] = t;
      }
      g.setAttribute("skinIndex", new T.BufferAttribute(indices, 4));
      g.setAttribute("skinWeight", new T.BufferAttribute(weights, 4));
      const key =
        (n.material.map?.uuid || n.material.uuid) +
        ":" +
        !!g.index +
        ":" +
        Object.keys(g.attributes).sort().join();
      if (!mats.has(key)) mats.set(key, { mat: n.material.clone(), geos: [] });
      mats.get(key).geos.push(g);
    });
    skins.set(
      cacheKey,
      [...mats.values()].map(({ mat, geos }) => ({
        material: mat,
        geometry: geos.length === 1 ? geos[0] : mergeGeometries(geos),
      })),
    );
  }
  for (const { material, geometry } of skins.get(cacheKey)) {
    const mat = material.clone();
    if (mat.emissive) {
      mat.emissiveMap = mat.map;
      mat.emissive.setScalar(0.27);
    }
    mat.side = T.DoubleSide;
    mat.alphaTest = 0.36;
    mat.transparent = false;
    surface(mat, "skin", !!geometry.attributes.uv);
    const m = new T.SkinnedMesh(geometry, mat);
    root.add(m);
    m.bind(skeleton, new T.Matrix4());
    m.castShadow = true;
    m.frustumCulled = false;
  }
  root.userData.fit = "procedural T-pose";
  return animate(params);
}
