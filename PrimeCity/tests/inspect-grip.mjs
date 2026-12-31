import assert from "node:assert/strict";
import { driverHands, holdWheel } from "../rendering/hands.js";
import { Group } from "three";
export function checkHands(avatar, name) {
  const hands = driverHands(avatar);
  const meshes = hands.children.filter((m) => m.isMesh);
  const counts = ["Left", "Right"].map((side) =>
    meshes
      .filter((m) => m.name.startsWith(side))
      .reduce((sum, m) => sum + m.geometry.index.count / 3, 0),
  );
  console.log(name, counts);
  assert(counts.every((n) => n > 0));
  for (const m of meshes)
    assert(m.geometry.attributes.position.array.every(Number.isFinite));

  const wheel = new Group();
  wheel.position.set(0, -0.342, -1);
  holdWheel(hands, wheel);
  const left = hands.children.find((m) => m.isBone);
  const before = left.position.clone();
  wheel.rotation.z = 0.8;
  holdWheel(hands, wheel);
  assert(left.position.distanceTo(before) > 0.1);
  for (const m of meshes)
    assert(
      avatar.getObjectByProperty("material", m.material),
      "Must share the avatar material",
    );
  hands.dispose();
}
