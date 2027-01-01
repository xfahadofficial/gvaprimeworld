import { sim } from "./physics/world.js";
import { dress } from "./rendering/materials.js";
import { lite, high, scaleView } from "./quality.js";
import * as T from "three";
import R from "./node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs";
import { legacyDiffuse } from "./rendering/legacy.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
await R.init();
export { T, R };
export const V = T.Vector3,
  world = new R.World({ x: 0, y: -9.81, z: 0 }),
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(65, 1, 0.04, 1400),
  renderer = new T.WebGLRenderer({
    // The HDR pass resolves to a fullscreen triangle. MSAA on the output
    // buffer only adds memory and a redundant resolve on these profiles.
    antialias: false, // Keep Lite off multisampled buffers on low-memory GPUs.
    powerPreference: "high-performance",
  });
world.timestep = 1 / 60;
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = !lite;
renderer.shadowMap.autoUpdate = false;
renderer.info.autoReset = false;
renderer.toneMapping = T.ACESFilmicToneMapping;
window.onresize = () => {
  scaleView(renderer);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
window.onresize();
export function box(parent, color, w, h, d, x, y, z, solid = false) {
  const m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color, roughness: 0.42 }),
  );
  m.position.set(x, y, z);
  parent.add(m);
  m.castShadow = m.receiveShadow = true;
  if (solid) solidBox(x, y, z, w, h, d);
  return m;
}
export async function model(file, axis, size, yaw = 0) {
  const g = await raw(file),
    root = new T.Group();
  root.add(g);
  g.rotation.y += yaw;
  const bounds = () => new T.Box3().setFromObject(root);
  const span = bounds().getSize(new V())[axis];
  if (!Number.isFinite(span) || span <= 0) throw Error("Invalid mesh bounds");
  g.scale.multiplyScalar(size / span);
  const b = bounds(),
    c = b.getCenter(new V());
  c.y = b.min.y;
  g.position.sub(c);
  root.traverse((n) => {
    if (n.isMesh) n.castShadow = n.receiveShadow = true;
  });
  if (axis === "z" && size < 2) dress(root, "weapon");
  root.animations = g.animations;
  return root;
}
export const keys = {},
  pressed = new Set();
window.onkeydown = (e) => {
  if (!e.repeat) pressed.add(e.code);
  keys[e.code] = true;
};
window.onkeyup = (e) => (keys[e.code] = false);
window.onblur = () => {
  pressed.clear();
  for (const k in keys) keys[k] = false;
};
export const damp = T.MathUtils.damp,
  clamp = T.MathUtils.clamp;

// Shared helpers for local GLBs. Release replaced models to keep the garage bounded.
export function release(group) {
  if (!group) return;
  group.removeFromParent();
  const unique = new Set();
  group.traverse((n) => {
    if (!n.isMesh) return;
    unique.add(n.geometry);
    unique.add(n.material);
    for (const t of Object.values(n.material)) if (t?.isTexture) unique.add(t);
  });
  for (const resource of unique) {
    resource.dispose();
    if (resource.isTexture) resource.image?.close?.();
  }
}
export const loaded = new Set();
// Cap blob decoding across concurrent GLBs. Large districts can otherwise
// start hundreds of simultaneous embedded image requests in Chromium.
const decodeQueue = [];
let decoders = 0;
async function decode(task) {
  if (decoders >= (lite ? 1 : 2))
    await new Promise((resolve) => decodeQueue.push(resolve));
  else decoders++;
  try {
    return await task();
  } finally {
    const wake = decodeQueue.shift();
    if (wake) wake();
    else decoders--;
  }
}
const loader = new GLTFLoader().register(legacyDiffuse).register((parser) => {
  const load = parser.loadImageSource.bind(parser);
  // Decode embedded images directly. Object URLs can exhaust Chromium's
  // request budget for texture-heavy GLBs. Mip levels above the selected cap
  // only waste memory on parked cars and distant architecture.
  const cache = new Map();
  parser.loadImageSource = (i, handler) => {
    const src = parser.json.images[i];
    if (!handler.isImageBitmapLoader || src.bufferView === undefined)
      return decode(() => load(i, handler));
    if (cache.has(i)) return cache.get(i).then((t) => t.clone());
    const job = decode(async () => {
      const bytes = await parser.getDependency("bufferView", src.bufferView);
      const blob = new Blob([bytes], { type: src.mimeType });
      const opts = { premultiplyAlpha: "none", colorSpaceConversion: "none" };
      let bmp = await createImageBitmap(blob, opts);
      const limit = !lite
        ? renderer.capabilities.maxTextureSize
        : parser.options.path?.includes("world/")
          ? 256
          : parser.options.path?.includes("cache/park")
            ? 320
            : lite
              ? 384
              : high && navigator.deviceMemory > 8
                ? 768
                : (navigator.deviceMemory || 8) <= 8
                  ? 512
                  : 768;
      const ratio = limit / Math.max(bmp.width, bmp.height);
      if (ratio < 1) {
        const smaller = await createImageBitmap(bmp, {
          ...opts,
          resizeWidth: Math.max(1, Math.round(bmp.width * ratio)),
          resizeHeight: Math.max(1, Math.round(bmp.height * ratio)),
          resizeQuality: "high",
        });
        bmp.close();
        bmp = smaller;
      }
      const t = new T.Texture(bmp);
      t.anisotropy = lite
        ? Math.min(4, renderer.capabilities.getMaxAnisotropy())
        : Math.min(8, renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      return t;
    });
    const valid = job.catch((err) => {
      console.warn("Texture unavailable. Using neutral texel", i, err.message);
      const t = new T.DataTexture(new Uint8Array([210, 210, 210, 255]), 1, 1);
      t.needsUpdate = true;
      return t;
    });
    cache.set(i, valid);
    return valid;
  };
  return { name: "PrimeCityImageQueue" };
});
const cache = await fetch("/cache/lite/index.json")
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({}));
export async function raw(file) {
  // The trimmed modular city omits hundreds of unused fixtures. Reuse it
  // on all profiles. Budget vehicle geometry separately from lighting.
  const optimized =
    lite ||
    cache[file] === "cache/lite/0.glb" ||
    cache[file] === "cache/lite/1.glb";
  const { scene: root, animations } = await loader.loadAsync(
    "/" + ((optimized && cache[file]) || file),
  );
  // Lite retains albedo, normal maps and metal/roughness. Collapse optional
  // clearcoat, transmission and specular shader permutations on older GPUs.
  if (lite) {
    const shared = new Map();
    function simplify(m) {
      if (!m?.isMeshPhysicalMaterial) return m;
      if (!shared.has(m)) {
        const plain = new T.MeshStandardMaterial();
        T.MeshStandardMaterial.prototype.copy.call(plain, m);
        if (m.transmission > 0) {
          plain.transparent = true;
          plain.opacity = Math.min(
            m.opacity,
            Math.max(0.24, 1 - m.transmission * 0.72),
          );
          plain.depthWrite = false;
          plain.forceSinglePass = true;
        }
        shared.set(m, plain);
      }
      return shared.get(m);
    }
    root.traverse((n) => {
      if (n.isMesh)
        n.material = Array.isArray(n.material)
          ? n.material.map(simplify)
          : simplify(n.material);
    });
  }
  root.animations = animations;
  root.updateMatrixWorld(true);
  loaded.add(file);
  return root;
}
export function canvas(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let seed = 13925;
export function rng() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
export const low = lite;
export { solidBox as solid };
function solidBox(x, y, z, w, h, d) {
  sim.box(new V(w / 2, h / 2, d / 2), new V(x, y, z));
  return world.createCollider(
    R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z),
  );
}
export const shadowMap = canvas(128, 128, (c, w, h) => {
  const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, "#10091ce0");
  g.addColorStop(0.65, "#0a051385");
  g.addColorStop(1, "#0000");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
});
export function shadow(parent, w, d, y = 0.023) {
  const m = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  if (lite && w < 1.5) {
    m.scale.y = 2.15;
    m.position.z = 0.46;
    m.material.opacity = 0.7;
  }
  m.position.y = y;
  m.renderOrder = 2;
  parent.add(m);
  return m;
}
