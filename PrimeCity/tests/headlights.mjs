import assert from "node:assert/strict";
import * as T from "three";
import { headlights } from "../rendering/headlights.js";

const scene = new T.Scene();
const update = headlights(scene);
const chassis = new T.Group();
chassis.rotation.y = 1.2;
chassis.position.set(-134, 0.55, 406);
const model = new T.Mesh(new T.BoxGeometry(1.92, 1.2, 4.6));
model.position.y = 0.055;
chassis.add(model);
scene.add(chassis);
update(chassis, model, -0.545, 1);
const beams = [];
scene.traverse((node) => {
  if (node.isSpotLight) beams.push(node);
  assert.ok(!node.isSprite);
});
assert.equal(beams.length, 2);
const casing = chassis.children[1];
assert.equal(casing.children.length, 2);
for (const panel of casing.children) {
  assert.ok(panel.position.z < -2.3);
  assert.equal(panel.children.length, 5);
}
const low = beams[0].map;
for (const beam of beams) {
  assert.equal(beam.distance, 55);
  assert.ok(beam.target.position.z < beam.position.z);
  assert.ok(beam.target.position.y < beam.position.y);
  assert.ok(beam.parent.position.equals(chassis.position));
  assert.ok(beam.parent.quaternion.equals(chassis.quaternion));
}
update(chassis, model, -0.545, 2);
assert.equal(beams[0].distance, 115);
assert.ok(beams[0].intensity > 340);
assert.notEqual(beams[0].map, low);
const row = (74 * 128 + 64) * 4;
assert.equal(low.image.data[row], 0);
assert.ok(beams[0].map.image.data[row] > 0);
update(chassis, model, -0.545, 0);
assert.ok(beams.every((b) => b.intensity === 0));
const traffic = new T.Mesh(new T.BoxGeometry(2, 1.2, 5).translate(0, 0.6, 0));
scene.add(traffic);
update(traffic, traffic, 0, 1);
assert.equal(casing.parent, traffic);
assert.ok(casing.children[0].position.z < -2.5);
assert.ok(beams.every((b) => b.intensity > 0 && b.map === low));
update(chassis, model, -0.545, 1);
assert.equal(casing.parent, chassis);
assert.equal(scene.getObjectsByProperty("isSpotLight", true).length, 2);
console.log(
  "Headlights: fitting, modes, projection masks and traffic transfer OK",
);
