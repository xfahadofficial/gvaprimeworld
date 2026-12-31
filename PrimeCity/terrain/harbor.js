import { T, scene, solid } from "../core.js";
import { batch, board } from "./highway.js";
import { plane, freighter } from "../rideModels.js";
// Runway access from the quay. A shallow viaduct spans the launch channel.
export function harbor() {
  const apron = batch(),
    b = apron.box,
    white = 0xf2ede5,
    steel = 0x32495b,
    glass = 0x38718b;
  // Continue the quay down below the waterline. Keep the surface flush
  // with the street, so a swimmer can climb over the low top rail.
  b(124.65, -0.94, 0, 0.7, 1.88, 1200, 0x797471, 0, false, 0, true);
  for (let z = -594; z < 599; z += 12)
    b(125, -0.62, z, 0.19, 1.21, 0.6, 0x594337);
  const bridge = (x) =>
    Math.max(0, Math.min((x - 125) * 0.148, (199 - x) * 0.151, 4.2));
  for (let x = 125; x < 199; x += 2) {
    const h = bridge(x),
      dh = bridge(x + 2) - h,
      roll = Math.atan2(dh, 2);
    b(
      x + 1,
      h + dh * 0.5 - 0.21,
      216,
      2.055,
      0.4,
      16,
      0x45454d,
      0,
      false,
      roll,
      true,
    );
    for (const side of [-1, 1]) {
      b(
        x + 1,
        h + dh * 0.5 + 0.47,
        216 + side * 7.9,
        2.06,
        0.94,
        0.24,
        white,
        0,
        false,
        roll,
        true,
      );
      b(
        x + 1,
        h + dh * 0.5 + 0.03,
        216 + side * 0.17,
        2.04,
        0.04,
        0.095,
        0xffd47d,
        0,
        true,
        roll,
      );
    }
  }
  for (const x of [139, 164, 187])
    for (const z of [210, 222])
      b(x, -0.35, z, 1.3, bridge(x) * 2 + 0.1, 1.3, steel, 0, false, 0, true);
  b(242, -0.55, 65, 103, 1.1, 338, 0x5f6268, 0, false, 0, true);
  b(221, -0.55, 214, 78, 1.1, 32, 0x57575a, 0, false, 0, true);
  for (const x of [210, 229, 243, 257])
    for (let z = -90; z < 207; z += 9) b(x, 0.017, z, 0.11, 0.023, 5, 0xf3e4c1);
  // Open terminal canopy with glazed departures hall and a control tower.
  b(282, 6, 99, 20, 12, 125, glass, 0, false, 0, true);
  b(277, 13, 99, 38, 0.8, 134, white);
  for (let z = 35; z <= 163; z += 8) {
    b(262, 6.5, z, 0.64, 13, 0.64, white, 0, false, 0, true);
    b(271.8, 6, z, 0.66, 12, 0.19, white);
    b(266, 12.36, z, 12, 0.11, 0.22, 0x70efed, 0, true);
  }
  for (const h of [1, 6, 11]) b(271.6, h, 99, 0.9, 0.45, 125, steel);
  board(
    "PRIME   /   AIRPORT",
    "TERMINAL  1     ·     DEPARTURES",
    259,
    11,
    106,
    -Math.PI / 2,
    29,
    4,
  );
  b(273, 17, 2, 6, 34, 6, white, 0, false, 0, true);
  for (const [h, w, c] of [
    [32, 12, steel],
    [34, 15, glass],
    [36, 16, white],
  ])
    b(273, h, 2, w, 2, w, c);
  b(273, 40, 2, 0.28, 9, 0.28, white);
  b(273, 44.7, 2, 0.8, 0.8, 0.8, 0xff534a, 0, true);
  for (let i = 0; i < 48; i++) b(292, 1, -100 + i * 7, 0.28, 2, 0.28, steel);
  apron.finish();
  const parked = [];
  for (const z of [-63, -21, 21]) {
    const { g } = plane();
    g.position.set(238, 0.02, z);
    g.rotation.y = -Math.PI / 2;
    scene.add(g);
    parked.push(g);
    solid(238, 1.22, z, 7.8, 2.3, 2.1);
  }
  const port = batch(),
    q = port.box;
  for (const z of [370, 490]) {
    q(166, -0.45, z, 83, 1, 25, 0x50585b, 0, false, 0, true);
    for (let k = 0; k < 5; k++)
      for (let i = 0; i < 3; i++)
        q(
          140 + k * 12,
          1.4 + i * 2.64,
          z - 7,
          11.8,
          2.6,
          2.6,
          [0xc95432, 0x1b727a, 0x416296, 0xf2be54][(i + k) % 4],
          0,
          false,
          0,
          true,
        );
    for (const x of [152, 187]) {
      for (const side of [-1, 1])
        q(x, 11, z + side * 5, 1.45, 22, 1.3, 0xf79529, 0, false, 0, true);
      q(x + 6, 22, z, 36, 1.6, 2, 0xf79529);
      q(x, 26, z, 1.2, 8, 1.2, 0xffad26);
      q(x + 20, 17, z, 0.15, 9, 0.15, steel);
    }
  }
  board("PORT   07", "FREIGHT   /   MARINA", 123, 5, 429, -Math.PI / 2);
  port.finish();
  const vessel = freighter().g;
  vessel.position.set(230, -0.83, 485);
  vessel.rotation.y = Math.PI / 2;
  scene.add(vessel);
  solid(230, 1, 485, 31, 4, 8);
  return (p) => {
    for (const m of parked)
      m.visible = m.position.distanceToSquared(p) < 165 ** 2;
    vessel.visible = vessel.position.distanceToSquared(p) < 315 ** 2;
  };
}
