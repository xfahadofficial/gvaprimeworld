import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { Box3 } from "three";
import R from "@dimforge/rapier3d-compat";
import { metros } from "../terrain/hubs.js";
registerHooks({
  load(url, ctx, next) {
    if (url.endsWith("/core.js"))
      return {
        format: "module",
        shortCircuit: true,
        source: `
 import * as T from "three";
 export {T};
 export async function model(){throw Error("Intentional missing GLB fixture for procedural fallback")}
 export const scene=new T.Scene(),V=T.Vector3,solid=()=>{},canvas=(w,h,paint)=>{
 paint({fillRect(){}},w,h);return new T.Texture()
 };`,
      };
    if (url.endsWith("/terrain/highway.js"))
      return {
        format: "module",
        shortCircuit: true,
        source: "export const batch=()=>({box(){},finish(){}}),board=()=>{};",
      };
    return next(url, ctx);
  },
});
await R.init();
const { scene } = await import("../core.js");
const { cityDetails } = await import("../terrain/landmarks.js");
const dubai = metros.find((c) => c.id === "dubai");
const world = new R.World({ x: 0, y: -9.81, z: 0 });
await cityDetails(dubai, [], (vertices) => {
  const v = Float32Array.from(vertices);
  assert(v.every(Number.isFinite));
  world.createCollider(
    R.ColliderDesc.trimesh(
      v,
      Uint32Array.from({ length: v.length / 3 }, (_, i) => i),
    ),
  );
});
world.step();
const burj = scene.getObjectByName("Burj Khalifa");
assert.equal(burj.children.length, 3);
const box = new Box3().setFromObject(burj, true);
assert.equal(box.max.y, 828);
assert.equal(box.min.y, 0);
let radius = 0;
for (const mesh of burj.children) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++)
    radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
  assert(mesh.geometry.attributes.normal.array.every(Number.isFinite));
}
assert(radius < 48);
const data = JSON.parse(readFileSync("terrain/dubai.json"));
function clear(points, margin = 0) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [u, v] = points[i],
      dx = u - a,
      dz = v - b;
    const t = Math.min(
      1,
      Math.max(0, -(dx * a + dz * b) / (dx * dx + dz * dz || 1)),
    );
    assert(Math.hypot(a + dx * t, b + dz * t) > radius + margin);
  }
}
for (const [, w, path] of data.roads) clear(path, w / 2);
for (const [, footprint] of data.buildings) clear([...footprint, footprint[0]]);
for (const y of [1.5, 310, 598, 818]) {
  for (let k = 0; k < 36; k++) {
    const a = (k * Math.PI) / 18,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const hit = world.castRay(
      new R.Ray(
        { x: dubai.x + 55 * dx, y, z: dubai.z + 55 * dz },
        { x: -dx, y: 0, z: -dz },
      ),
      55,
      true,
    );
    assert(
      hit && hit.timeOfImpact > 55 - radius - 0.02,
      "missing tower contact at " + [y, k],
    );
  }
}
world.free();
console.log(
  "PASS fallback Burj Khalifa, 828 m, 144 façade casts, surveyed road and building clearance",
);

for (const [city, name, height] of [
  ["paris", "Eiffel Tower", 330],
  ["tokyo", "Tokyo Tower", 333],
]) {
  await cityDetails(
    metros.find((c) => c.id === city),
    [],
    () => {},
  );
  const tower = scene.getObjectByName(name);
  const bounds = new Box3().setFromObject(tower, true);
  assert.equal(bounds.max.y, height);
  assert.equal(bounds.min.y, 0);
  assert(tower.children.length <= 8);
  console.log(
    "PASS",
    name,
    height,
    "m",
    tower.children.length,
    "material batches",
  );
}
