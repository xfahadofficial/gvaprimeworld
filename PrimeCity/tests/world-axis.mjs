import fs from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import assert from "node:assert/strict";
const loader = new GLTFLoader().register((parser) => {
  parser.loadTexture = () => Promise.resolve(new T.Texture());
  return { name: "mock" };
});
const ids = Object.keys(JSON.parse(fs.readFileSync("world/index.json")));
for (const id of ids) {
  const b = fs.readFileSync("world/" + id + ".glb");
  const { scene } = await loader.parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    "",
  );
  const box = new T.Box3().setFromObject(scene, true),
    size = box.getSize(new T.Vector3());
  assert(size.toArray().every((v) => v > 0 && Number.isFinite(v)));
  let n = 0;
  let slices = Array(10).fill(0);
  scene.traverse((m) => {
    if (!m.isMesh) return;
    let v = new T.Vector3(),
      a = m.geometry.attributes.position;
    for (let i = 0; i < a.count; i += 3) {
      v.fromBufferAttribute(a, i)
        .applyMatrix4(m.matrixWorld)
        .sub(box.min)
        .divide(size);
      let h = Math.min(9, Math.floor(v.z * 10));
      slices[h] = Math.max(slices[h], Math.abs(v.x - 0.5) * 2);
    }
    if (id === "earth")
      console.log(m.name, new T.Box3().setFromObject(m).getSize(v).toArray());
  });
  console.log(
    "span by longitudinal section",
    slices.map((x) => Math.round(x * 9)).join(""),
  );
  scene.traverse((m) => {
    if (m.isMesh) n++;
  });
  console.log(
    id,
    size.toArray().map((x) => +x.toPrecision(3)),
    n,
  );
}
assert.equal(ids.length, 21);
