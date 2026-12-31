import assert from "node:assert/strict";
import {
  fitAircraft,
  animateAircraft,
  approachLights,
} from "../terrain/flightRig.js";
import * as T from "three";
import fs from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
for (const [id, len, yaw] of [
  ["mh-6", 10, 0],
  ["ah-64", 15, 2],
  ["orion", 9, 2],
  ["atr", 26, 1],
]) {
  const b = fs.readFileSync("world/" + id + ".glb"),
    o = b.readUInt32LE(12) + 20,
    j = JSON.parse(b.subarray(20, o));
  j.materials = j.materials.map(() => ({}));
  j.buffers[0].uri =
    "data:application/octet-stream;base64," +
    b.subarray(o + 8).toString("base64");
  globalThis.ProgressEvent = class {};
  const g = (await new GLTFLoader().parseAsync(JSON.stringify(j), "")).scene;
  g.rotation.y = (yaw * Math.PI) / 2;
  const box = new T.Box3().setFromObject(g, true),
    k = len / box.getSize(new T.Vector3()).z;
  g.scale.setScalar(k);
  g.position
    .copy(box.getCenter(new T.Vector3()))
    .setY(box.min.y)
    .multiplyScalar(-k);
  g.updateMatrixWorld(true);

  const wrapper = new T.Group();
  wrapper.add(g);
  fitAircraft(wrapper, id);
  const rotors = [];
  wrapper.traverse((m) => {
    if (m.userData.spin) rotors.push(m);
  });
  assert.equal(rotors.length, id === "orion" ? 1 : 2);
  assert.equal(
    wrapper.getObjectByName("Navigation lights").geometry.attributes.position
      .count,
    6,
  );
  const start = rotors.map((m) => m.position.clone());
  for (let i = 0; i < 60; i++) animateAircraft(wrapper, 1 / 60, true);
  rotors.forEach((m, i) => {
    assert(m.position.equals(start[i]));
    assert(m.quaternion.angleTo(new T.Quaternion()) > 0.01);
    assert(m.userData.rate > 14);
  });
  for (let i = 0; i < 240; i++) animateAircraft(wrapper, 1 / 60, false);
  assert(rotors.every((m) => m.userData.rate < 0.05));
  console.log(
    id,
    "PASS spin and rundown",
    rotors.map((m) => m.userData.spin),
  );
}
const rig = new T.Group(),
  update = approachLights(rig);
const tint = rig.children[0].geometry.attributes.tint;
for (const shuttle of [false, true])
  for (const [scale, white] of [
    [0.2, 0],
    [1, 2],
    [2, 4],
  ]) {
    update(
      (shuttle ? 156 : 1170 * Math.tan(Math.PI / 60)) * scale,
      1490,
      shuttle,
    );
    let lit = 0;
    for (let j = tint.count - 4; j < tint.count; j++)
      if (tint.getY(j) > 0.5) lit++;
    assert.equal(lit, white);
  }
console.log(
  "PASS approach indicators for conventional and shuttle glide paths",
);
