import * as T from "three";
import { alignVehicle, bindWheels, fallbackCar } from "../pipeline/vehicle.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import assert from "node:assert/strict";
for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
  const src = fallbackCar();
  src.rotation.y = yaw;
  const m = alignVehicle(src);
  const ids = bindWheels(m);
  assert.equal(ids.filter(Boolean).length, 4);
  for (let i = 0; i < 4; i++) {
    const wheel = m.getObjectByName(ids[i]),
      b = new T.Box3().setFromObject(wheel),
      p = b.getCenter(new T.Vector3());
    assert.equal(p.z < 0, i < 2);
    assert.equal(p.x > 0, Boolean(i % 2));
    assert.equal(wheel.children[0].name.startsWith("front"), i < 2);
    const hub = new T.Group();
    m.add(hub);
    hub.position.copy(p);
    hub.attach(wheel);
    hub.rotation.set(-0.35, i < 2 ? 0.25 : 0, 0, "YXZ");
    m.updateMatrixWorld(true);
    assert.ok(
      new T.Box3()
        .setFromObject(wheel)
        .getCenter(new T.Vector3())
        .distanceTo(p) < 0.001,
    );
    assert.ok(new T.Vector3(0, 1, 0).applyQuaternion(hub.quaternion).z < 0);
  }
}
const test = fallbackCar();
test.updateMatrixWorld(true);
const all = mergeGeometries(
  test.children.map((n) => n.geometry.clone().applyMatrix4(n.matrixWorld)),
);
const combined = alignVehicle(new T.Mesh(all, new T.MeshStandardMaterial()));
assert.equal(bindWheels(combined).filter(Boolean).length, 4);
let total = 0;
combined.traverse((n) => {
  if (n.isMesh) total += n.geometry.index.count;
});
assert.equal(total, all.index.count, "triangle conservation");
const unlabelled = fallbackCar();
unlabelled.traverse((n) => (n.name = ""));
const m = alignVehicle(unlabelled, { forward: "+Z" });
assert.equal(bindWheels(m).filter(Boolean).length, 4);
assert.equal(m.userData.alignment.confidence, "override");
console.log(
  "PASS · +/- X and Z, labels, positional wheels, steering and spin pivots",
);
