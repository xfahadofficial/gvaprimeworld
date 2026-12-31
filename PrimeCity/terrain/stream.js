import { corridor } from "./route.js";
import { gravel, decorate } from "./trail.js";
import { T, V, world, R, scene, solid } from "../core.js";
import { quality } from "../quality.js";
import { unpack, origin, size, step, bend, tile } from "./atlas.js";
import { sim } from "../physics/world.js";
let data,
  lastX = Infinity,
  lastZ = Infinity,
  lastLevel = -1;
// Cache a hillshade of the same graded samples as the physics heightfield.
let relief;
export function reliefMap() {
  if (relief || !data) return relief;
  relief = document.createElement("canvas");
  relief.width = 287;
  relief.height = 480;
  const ctx = relief.getContext("2d"),
    pixels = ctx.createImageData(287, 480);
  for (let j = 0; j < 480; j++)
    for (let i = 0; i < 287; i++) {
      const k = j * size + i,
        h = data[k];
      const slope = h * 2 - data[k + 1] - data[k + size];
      const level = Math.max(
        -12,
        Math.min(38, slope * 5 + Math.floor(h / 6) * 3),
      );
      pixels.data.set(
        [32 + level, 57 + level * 1.28, 54 + level * 0.85, 255],
        (j * 287 + i) * 4,
      );
    }
  ctx.putImageData(pixels, 0, 0);
  return relief;
}
const chunks = new Map();
// Keep a small pool of reusable terrain meshes
// on repeat laps, keeping only the visible neighbourhood attached.
const cache = new Map();
const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
gravel(mat);
const scrub = new T.Color(0x657349),
  rock = new T.Color(0x907969),
  trail = new T.Color(0xbb9063);
const shade = new T.Color();
function add(i, j, key) {
  if (cache.has(key)) {
    const entry = cache.get(key);
    scene.add(entry.mesh);
    chunks.set(key, entry);
    return;
  }
  const { positions, indices } = tile(data, i, j);
  const colors = new Float32Array(positions.length),
    uv = new Float32Array((positions.length / 3) * 2);
  for (let n = 0; n < positions.length; n += 3) {
    const x = positions[n],
      y = positions[n + 1],
      z = positions[n + 2];
    uv[(n / 3) * 2] = x / 8;
    uv[(n / 3) * 2 + 1] = z / 8;
    const noise =
      Math.sin(x * 11.3 + z * 3.73) * 0.09 +
      Math.sin(x * 0.038 + z * 0.019) * 0.14;
    shade.copy(scrub).lerp(rock, T.MathUtils.clamp(y * 0.011 + noise, 0, 1));
    if (x <= -320)
      shade.lerp(
        trail,
        T.MathUtils.clamp((9 - Math.abs(z - bend(x))) * 0.33, 0, 1),
      );
    shade.multiplyScalar(1 + noise).toArray(colors, n);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
  geo.setIndex(new T.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  decorate(mesh, data, i, j);
  scene.add(mesh);
  const entry = { mesh };
  cache.set(key, entry);
  chunks.set(key, entry);
}
// Prioritize colliders. Distant mesh uploads are spread across display frames.
const pending = [];
function pump() {
  if (!pending.length) return;
  const { i, j, key } = pending.pop();
  if (!chunks.has(key)) add(i, j, key);
}
export function stream(p) {
  if (!data) return;
  const x = Math.floor((p.x - origin) / 128),
    z = Math.floor((p.z - origin) / 128);
  if (x === lastX && z === lastZ && quality.level === lastLevel) return pump();
  pending.length = 0;
  lastX = x;
  lastZ = z;
  lastLevel = quality.level;
  const r = [3, 3, 4, 5][lastLevel],
    needed = new Set();
  for (let i = Math.max(0, x - r); i <= Math.min(8, x + r); i++)
    for (let j = Math.max(0, z - r); j <= Math.min(14, z + r); j++) {
      // Keep city, airfield and sea clear of coincident ground.
      if (i >= 6 && j >= 4 && j <= 11) continue;
      if (Math.hypot(i - x, j - z) > r + 0.25) continue;
      const key = i * 16 + j;
      needed.add(key);
      if (!chunks.has(key)) {
        if (Math.abs(i - x) > 1 || Math.abs(j - z) > 1) {
          pending.push({ i, j, key, dist: (i - x) ** 2 + (j - z) ** 2 });
          continue;
        }
        add(i, j, key);
      }
    }
  pending.sort((a, b) => b.dist - a.dist);
  pump();
  for (const [key, c] of chunks)
    if (!needed.has(key)) {
      c.mesh.removeFromParent();
      chunks.delete(key);
      if (cache.size > needed.size + 12) {
        cache.delete(key);
        for (const child of c.mesh.children) child.dispose();
        c.mesh.geometry.dispose();
      }
    }
}
export async function loadTerrain() {
  const response = await fetch("/terrain/west.bin");
  if (!response.ok) throw Error("Missing terrain/west.bin");
  data = unpack(await response.arrayBuffer());
  // Lower the flat city footprint below the road; the shore ends at X=125.
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = origin + i * step,
        z = origin + j * step;
      if (x > 124) data[j * size + i] = -30;
      else data[j * size + i] = corridor(x, z, data[j * size + i]);
    }
  sim.terrain(data, size, step, new V(origin, 0, origin));
  // Build static Rapier terrain once. The former 128 m boundary transition
  // allocated and destroyed several triangle-mesh BVHs on the driving frame.
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 14; j++) {
      if (i >= 6 && j >= 4 && j <= 11) continue;
      const heights = new Float32Array(33 * 33);
      for (let u = 0; u < 33; u++)
        for (let v = 0; v < 33; v++)
          heights[u * 33 + v] = data[(j * 32 + v) * size + i * 32 + u];
      world.createCollider(
        R.ColliderDesc.heightfield(32, 32, heights, {
          x: 128,
          y: 1,
          z: 128,
        }).setTranslation(origin + i * 128 + 64, 0, origin + j * 128 + 64),
      );
    }
  for (const z of [-1018, 890]) solid(-449, 75, z, 1150, 400, 1);
  solid(-1018, 75, -64, 1, 400, 1910);
  for (const z of [-810, 755]) solid(124.5, 0.35, z, 1, 1.4, z < 0 ? 420 : 310);
  stream(new V(0, 0, 55));
  while (pending.length) pump();
}
