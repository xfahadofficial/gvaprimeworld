import * as T from "three";
import { lite } from "../quality.js";
// Generate tileable height fields once. Tangent normals use central differences.
// The packed texture uses red for occlusion, green for microfacet roughness.
const cache = new Map(),
  tau = 2 * Math.PI;
export function field(kind, source) {
  if (cache.has(kind)) return cache.get(kind);
  const n = source?.width || 128;
  const heights = new Float32Array(n * n),
    norm = new Uint8Array(n * n * 4),
    packed = new Uint8Array(norm.length);
  const img = source?.getContext("2d").getImageData(0, 0, n, n).data;
  let seed = 91;
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n,
      v = Math.floor(i / n) / n;
    const grain =
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const grooves =
      Math.cos(u * tau * 9 + 2 * Math.abs(Math.sin(v * tau * 4))) > 0.62 ||
      Math.cos(v * tau * 5) > 0.89;
    const mortar =
      Math.abs(Math.sin(v * tau * 9)) < 0.15 ||
      Math.abs(Math.sin((u + (Math.floor(v * 18) % 2) / 16) * tau * 4)) < 0.1;
    const h = img
      ? img[i * 4] / 84
      : kind === "tread"
        ? grooves
          ? 0.14
          : 0.87
        : kind === "facade"
          ? mortar
            ? 0.31
            : 0.83
          : kind === "water"
            ? 0.47 +
              0.19 * Math.sin(u * tau * 7 + Math.sin(v * tau * 4)) +
              0.15 * Math.cos(v * tau * 5 + Math.sin(u * tau * 3))
            : 0.46 + 0.25 * grain;
    heights[i] = h;
    const rough = img
      ? 0.47 +
        0.29 * h +
        0.025 * Math.sin(tau * (u * 2 + v) + 1.9 * Math.cos(tau * v * 4)) +
        0.022 * Math.sin(tau * (u - v * 3) + 2.6 * Math.sin(tau * u * 4))
      : 0.8 + 0.2 * grain;
    packed.set(
      [
        Math.min(255, 165 + h * 135),
        Math.round(T.MathUtils.clamp(rough, 0.12, 1) * 255),
        255,
        255,
      ],
      4 * i,
    );
  }
  const at = (x, y) => heights[((y + n) % n) * n + ((x + n) % n)];
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = (i / n) | 0;
    const dx = at(x - 1, y) - at(x + 1, y),
      dy = at(x, y - 1) - at(x, y + 1);
    const k = 127 / Math.hypot(dx, dy, 1);
    norm.set([128 + dx * k, 128 - dy * k, 128 + k, 255], 4 * i);
  }
  const texture = (bytes) => {
    const t = new T.DataTexture(bytes, n, n);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.flipY = true;
    t.generateMipmaps = true;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    const repeats = { asphalt: 52, water: 74, tread: 4, facade: 1 };
    t.repeat.setScalar(repeats[kind] || 1);
    t.needsUpdate = true;
    return t;
  };
  const result = { normalMap: texture(norm), roughnessMap: texture(packed) };
  cache.set(kind, result);
  return result;
}
const prepared = new WeakSet();
export function surface(mat, role, uv = true) {
  if (!mat?.isMeshStandardMaterial || prepared.has(mat)) return;
  prepared.add(mat);
  const name = mat.name.toLowerCase();
  // Transmissive glass forces another scene render. Preserve specular highlights
  // and use tinted alpha for windows. Full transmission otherwise causes a
  // complete extra scene render in both the HDR and planar reflection passes.
  if (mat.transmission > 0) {
    mat.opacity = Math.min(
      mat.opacity,
      Math.max(0.24, 1 - mat.transmission * 0.72),
    );
    mat.transmission = 0;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.forceSinglePass = true;
  }
  const rubber = /tyre|tire|rubber/.test(name) && !/brake|disk/.test(name);
  if (uv && !lite) {
    const tile = field(
      rubber ? "tread" : role === "facade" ? "facade" : "grain",
    );
    if (!mat.normalMap && (rubber || role === "facade")) {
      mat.normalMap = tile.normalMap;
      mat.normalScale.setScalar(rubber ? 0.75 : 0.26);
    }
    if (!mat.roughnessMap) {
      mat.roughnessMap = tile.roughnessMap;
      if (/chrome|polish/.test(name)) {
        mat.metalness = 0.97;
        mat.roughness = 0.19;
      } else if (/glass|window/.test(name)) mat.roughness = 0.115;
      else if (/rust|matte/.test(name) || rubber) mat.roughness = 0.92;
      else if (/paint|body/.test(name)) mat.roughness = 0.32;
    }
  }
  if (role === "facade") return;
  const organic =
    role === "palm" || role === "skin" || /leaf|cloth|flag|skin/.test(name);
  const rim = role === "car" ? 0.066 : 0.045;
  // Thin-surface backlighting for foliage and a wrapped diffuse scattering
  // approximation for warm skin texels. Material maps are preserved.
  mat.customProgramCacheKey = () => "gva-" + role + organic;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
 float rimTerm=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight+=vec3(.94,.79,.69)*rimTerm*${rim};
 #if NUM_DIR_LIGHTS > 0
 ${
   organic
     ? `float scatter=max(0.,dot(-normal,directionalLights[0].direction)*.68+.32);
 float tissue=${role === "skin" ? "smoothstep(.015,.2,diffuseColor.r-diffuseColor.b)" : "1."};
 outgoingLight+=scatter*tissue*directionalLights[0].color*diffuseColor.rgb*vec3(.19,.108,.065);`
     : ""
 }
 #endif
 #include <opaque_fragment>`,
    );
  };
}
export function dress(root, role) {
  root.traverse((n) => {
    if (n.isMesh)
      for (const mat of Array.isArray(n.material) ? n.material : [n.material])
        surface(mat, role, !!n.geometry.attributes.uv);
  });
}
