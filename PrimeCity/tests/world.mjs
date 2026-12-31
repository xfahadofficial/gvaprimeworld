import { hubs } from "../terrain/hubs.js";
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
  if (id === "animated")
    assert(
      size.x > 4 && size.x < 5 && size.y < 2,
      "Yacht bind pose includes detached accessories",
    );
  let n = 0;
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

for (const [, x] of hubs)
  assert(x - 453 > 127, "All marina berths must be offshore");
