import { animateAircraft, aircraftTick, approachLights } from "./flightRig.js";
import {
  apronEast,
  arrivals,
  taxiways,
  arrivalPaint,
  circuit,
} from "./airfield.js";
import { beachFacade } from "../rendering/surfaces.js";
import { T, scene, solid } from "../core.js";
import { road } from "../weather.js";
import { batch, board } from "./highway.js";

// One continuous collision slab, one textured apron mesh and local batches
// for fixtures. Paint is visual only and never catches wheels or landing gear.
const pavement = road.material.clone();
pavement.vertexColors = true;
pavement.onBeforeCompile = road.material.onBeforeCompile;
const paint = 0xf1ebde,
  amber = 0xffbc47,
  steel = 0x293d4a,
  glass = 0x376579,
  cyan = 0x71eeed;
function apron(x, z) {
  const positions = [],
    colors = [],
    uv = [],
    indices = [];
  const c = new T.Color();
  function patch(cx, cz, w, d, h, tint) {
    const i = positions.length / 3;
    c.setHex(tint);
    for (const [a, b] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ]) {
      const u = cx + (a * w) / 2,
        v = cz + (b * d) / 2;
      positions.push(u, h, v);
      colors.push(c.r, c.g, c.b);
      uv.push(u / 445, -v / 1200);
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  patch((apronEast - 400) / 2, 0, 400 + apronEast, 1080, 0, 0xece1cf);
  patch(0, 0, 800, 30, 0.014, 0x8e959f);
  patch(0, 0, 26, 1080, 0.012, 0x8e959f);
  for (const u of [-320, -100]) patch(u, -263, 22, 500, 0.017, 0x858d97);
  for (const v of [-120, -420]) patch(-206, v, 383, 23, 0.018, 0x858d97);
  patch(-380, 223, 40, 388, 0.012, 0xb6ada5);
  for (let lane = 70; lane <= 370; lane += 50) {
    for (const side of [-1, 1])
      patch(lane, side * 270, 43, 506, 0.016, 0x888b91);
  }
  for (const v of taxiways) patch(222, v, 380, 27, 0.022, 0xa19d8e);
  patch(arrivals, 0, 58, 1052, 0.026, 0x66717f);
  const geom = new T.BufferGeometry();
  for (const [k, a, n] of [
    ["position", positions, 3],
    ["color", colors, 3],
    ["uv", uv, 2],
  ])
    geom.setAttribute(k, new T.Float32BufferAttribute(a, n));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const m = new T.Mesh(geom, pavement);
  m.position.set(x, 0, z);
  m.receiveShadow = true;
  scene.add(m);
  solid(x + (apronEast - 400) / 2, -1, z, 400 + apronEast, 2, 1080);
}

export function buildPort(x, z, name) {
  apron(x, z);
  let group = batch();
  const b = (u, y, v, w, h, d, tint, lit = false, body = false, roll = 0) =>
    group.box(x + u, y, z + v, w, h, d, tint, 0, lit, roll, body);
  const wall = (u, y, v, w, h, d, tint) =>
    b(u, y, v, w, h, d, tint, false, true);
  function flush() {
    group.finish();
    group = batch();
  }
  // Seawall, boulevard and cross-island taxiway.
  for (const side of [-1, 1]) {
    b(side < 0 ? -399.9 : apronEast - 0.1, -1.01, 0, 0.2, 2, 1080, steel);
    b(
      (apronEast - 400) / 2,
      -1.01,
      539.9 * side,
      400 + apronEast,
      2,
      0.2,
      steel,
    );
    b(side * 12, 0.023, 0, 0.17, 0.016, 1080, paint);
    b(0, 0.023, side * 14, 800, 0.016, 0.17, paint);
    b(side * 0.22, 0.024, 0, 0.12, 0.016, 1080, amber);
    b(0, 0.025, side * 0.22, 800, 0.016, 0.12, amber);
  }
  for (let i = -379; i < 394; i += 12)
    b(i, 0.028, -7, 0.14, 0.018, 0.15, amber, true);
  for (let i = -520; i <= 520; i += 13) {
    if (Math.abs(i) < 18) continue;
    for (const side of [-1, 1]) b(side * 6, 0.026, i, 0.14, 0.015, 6, paint);
  }
  flush();

  // Keep the service yard inside the airport district. The same
  // footprints drive the facade batch and both physics worlds.
  const positions = [],
    uv = [],
    colors = [],
    tint = new T.Color();
  const palette =
    name === "Paris"
      ? [0xf9dec4, 0xeed5c7]
      : name === "Tokyo"
        ? [0xe1c4bc, 0xa1acab]
        : [0x8ebacb, 0xf3deb5];
  for (let col = 0; col < 6; col++)
    for (let row = 0; row < 7; row++) {
      if (col !== 0 && col !== 5 && row !== 0 && row !== 6) continue;
      const u = [-363, -276, -231, -186, -141, -57][col],
        v = [-477, -366, -318, -270, -222, -174, -63][row];
      const floors =
        4 + ((col * 13 + row * 7 + name.length) % (name === "Paris" ? 4 : 14));
      const h = floors * 3.5;
      const geo = new T.BoxGeometry(32, h, 32)
        .toNonIndexed()
        .translate(u, h / 2, v);
      const a = geo.attributes.position,
        t = geo.attributes.uv;
      tint.set(palette[(col + row) % 2]);
      for (let i = 0; i < a.count; i++) {
        positions.push(a.getX(i), a.getY(i), a.getZ(i));
        colors.push(tint.r, tint.g, tint.b);
        uv.push(t.getX(i) * 10, t.getY(i) * floors);
      }
      solid(x + u, h / 2, z + v, 32, h, 32);
      b(u, h + 0.28, v, 32.6, 0.56, 32.6, steel);
      b(u, h + 1.8, v, 9, 3, 11, glass);
      b(u, 3.65, v + 16.15, 32, 0.21, 0.33, col % 2 ? amber : cyan, true);
    }
  const geom = new T.BufferGeometry();
  for (const [key, array, n] of [
    ["position", positions, 3],
    ["uv", uv, 2],
    ["color", colors, 3],
  ])
    geom.setAttribute(key, new T.Float32BufferAttribute(array, n));
  geom.computeVertexNormals();
  const towers = new T.Mesh(geom, beachFacade());
  towers.position.set(x, 0, z);
  towers.receiveShadow = towers.castShadow = true;
  scene.add(towers);
  flush();
  // Aircraft lanes are free of physical obstacles, including the edge beacons.
  for (const side of [-1, 1]) {
    for (let u = 70; u <= 370; u += 50) {
      for (const edge of [-1, 1]) {
        b(u + edge * 20, 0.034, 270 * side, 0.32, 0.02, 502, paint);
        for (let k = 24; k < 525; k += 30)
          b(
            u + edge * 21,
            0.069,
            k * side,
            0.35,
            0.105,
            0.42,
            k > 490 ? 0xff4846 : cyan,
            true,
          );
        for (let k = 0; k < 5; k++)
          b(
            u + edge * (3 + k * 3.4),
            0.036,
            side * 501,
            1.55,
            0.026,
            25,
            paint,
          );
        b(u + edge * 10, 0.035, side * 446, 4, 0.026, 21, paint);
      }
      for (let v = 35; v < 484; v += 24)
        b(u, 0.035, side * v, 0.54, 0.02, 13, paint);
      b(u, 0.035, side * 518, 40, 0.02, 0.75, paint);
      b(u, 0.035, side * 305, 40, 0.02, 0.27, amber);
    }
    flush();
  }
  arrivalPaint(b);
  flush();
  airportSites.push({ x, z, name });
  // International terminal. The covered curbside walk runs beside glazed walls.

  // Two long check-in halls. Sliding-door bays stay open on both sides.
  for (const u of [25, 39]) {
    wall(u, 9.5, -145, 0.35, 9, 212, glass);
    for (const [v, d] of [
      [-229, 44],
      [-146, 106],
      [-62, 46],
    ])
      wall(u, 2.5, v, 0.35, 5, d, glass);
  }
  for (const v of [-251, -39]) wall(32, 7, v, 14, 14, 0.4, glass);
  b(32, 0.024, -145, 13.7, 0.03, 212, 0xc1bfc0);
  for (let v = -243; v < -41; v += 8) {
    b(32, 5.25, v, 10, 0.08, 0.44, 0xcafffa, true);
    if (Math.abs(v + 203) < 9 || Math.abs(v + 89) < 9) continue;
    wall(36, 0.55, v, 1.4, 1.1, 5, steel);
    b(36, 1.14, v, 1.58, 0.1, 5.15, paint);
    b(36, 1.55, v, 0.13, 0.72, 1.3, cyan, true);
    wall(26.5, 0.28, v, 1.1, 0.56, 4, 0x1c3949);
    b(26.1, 0.86, v, 0.22, 0.78, 4, 0x34697b);
  }
  for (const v of [-203, -89])
    board("CHECK IN", "TRANSIT / GATES 01–07", x + 32, 4, z + v - 5, 0, 7, 1.5);

  wall(30, 14.4, -145, 25, 0.8, 218, paint);
  for (let i = -249; i <= -41; i += 8) {
    if (Math.abs(i + 89) < 5 || Math.abs(i + 203) < 5) continue;
    wall(19, 7, i, 0.52, 14, 0.52, steel);
    b(24.86, 7, i, 0.34, 14, 0.18, paint);
    b(39.18, 7, i, 0.42, 14, 0.18, paint);
    b(21.8, 13.91, i, 6, 0.12, 0.23, cyan, true);
  }
  for (const h of [6, 11, 15]) b(32, h, -145, 15, 0.48, 213, steel);
  board(
    name.toUpperCase() + " AIRPORT",
    "DEPARTURES     /     GATES 01 - 07",
    x + 32,
    10,
    z - 38.9,
    0,
    15,
    3.5,
  );
  // Drop-off and boarding lanes line up with the open terminal doors.
  for (const v of [-89, -203]) {
    for (const s of [-1, 1]) {
      b(18, 0.044, v + 3 * s, 13.4, 0.02, 0.18, amber);
      b(25, 3.44, v + 3.65 * s, 0.35, 6.88, 0.25, cyan, true);
      board(
        v === -89 ? "PASSENGER FLIGHTS" : "ARRIVALS",
        "CHECK IN    /    GATES 01–07",
        x + 32 + s * 7.35,
        5.82,
        z + v,
        (s * Math.PI) / 2,
        7.7,
        1.7,
      );
    }
    for (let k = -11; k < 13; k += 2) b(k, 0.05, v, 1, 0.016, 4, paint);
  }
  b(32, 0.07, -89, 5, 0.012, 3.5, 0x175562);
  for (const side of [-1, 1]) {
    b(32, 0.085, -89 + side * 1.7, 5, 0.012, 0.09, cyan, true);
    b(32 + side * 2.45, 0.085, -89, 0.09, 0.012, 3.5, cyan, true);
  }
  wall(29, 17, -300, 7, 34, 7, paint);
  wall(29, 35, -300, 14, 2, 14, steel);
  wall(29, 39, -300, 13, 6, 13, glass);
  wall(29, 42.6, -300, 16, 1.2, 16, paint);
  for (const h of [36, 41.8]) b(29, h, -300, 14, 0.24, 14, cyan, true);
  for (let i = 0; i < 6; i++)
    b(29, 44 + i * 1.6, -300, 0.45, 1.6, 0.45, i % 2 ? paint : 0xe53334);
  b(29, 53, -300, 0.59, 0.6, 0.59, 0xff453b, true);
  flush();
  // Open-front hangars and maintenance yard. The tank bays face the main road.
  for (const v of [70, 115, 160]) {
    wall(-131, 7, v, 1, 14, 35, steel);
    for (const s of [-1, 1]) {
      wall(-111, 7, v + s * 17, 40, 14, 1, 0x6c7567);
      for (let k = -128; k < -90; k += 6)
        b(k, 7, v + s * 17.55, 0.27, 14, 0.32, steel);
    }
    wall(-111, 14.5, v, 43, 1, 36, steel);
    b(-90.35, 13.6, v, 0.33, 0.38, 33, amber, true);
    for (const s of [-1, 1]) b(-67, 0.025, v + s * 7, 45, 0.025, 0.28, amber);
  }
  board(
    "DEFENCE AIR WING",
    "ARMOUR   /   MAINTENANCE",
    x - 89.8,
    14.6,
    z + 70,
    Math.PI / 2,
    21,
    3.5,
  );
  for (let v = 230; v <= 450; v += 55) {
    wall(-84, 5, v, 54, 10, 32, 0x696e5e);
    wall(-84, 10.35, v, 56, 0.7, 34, steel);
    for (let k = -102; k <= -66; k += 9)
      b(k, 3.7, v - 16.08, 7.2, 7.3, 0.2, 0x394652);
  }
  flush();
  // Marina terminal and covered boarding lanes. Quay gates stay clear.
  wall(-326, 5.2, 135, 36, 10.4, 139, glass);
  wall(-329, 10.85, 135, 54, 0.9, 149, paint);
  for (let v = 69; v < 205; v += 10) {
    wall(-353, 5.25, v, 0.48, 10.5, 0.48, steel);
    b(-344.3, 5.25, v, 0.63, 10.5, 0.4, paint);
  }
  board(
    name.toUpperCase() + " MARINA",
    "PASSENGER LOUNGE    /    PIER 01 - 03",
    x - 344.7,
    7,
    z + 130,
    -Math.PI / 2,
    29,
    4.3,
  );
  for (const v of [110, 185, 260]) {
    for (const s of [-1, 1]) {
      b(-377, 0.035, v + s * 6, 43, 0.024, 0.26, amber);
      wall(-398, 0.44, v + s * 12, 0.85, 0.88, 0.85, steel);
      b(-398, 0.96, v + s * 12, 1, 0.16, 1, amber, true);
      wall(-365, 4, v + s * 9, 0.5, 8, 0.5, steel);
    }
    wall(-365, 8.4, v, 8, 0.8, 19, paint);
    b(-369.1, 8.5, v, 0.26, 0.27, 19, cyan, true);
  }
  flush();
}

// Use a single moving airport set, reanchored on approach. The scheduled
// flight shares geometry and materials with the fitted ATR from the fleet.
const airportSites = [];
let motion,
  flight,
  elapsed = 0;
const pose = {};
function operationSet() {
  const group = new T.Group();
  const radar = new T.Group();
  radar.position.set(25, 45, -300);
  const paint = new T.MeshStandardMaterial({ color: 0xdddccf });
  const panels = new T.Mesh(new T.BoxGeometry(5.4, 1.37, 0.28), paint);
  const post = new T.Mesh(new T.CylinderGeometry(0.2, 0.26, 2, 8), paint);
  post.position.y = -1;
  radar.add(panels, post);
  group.add(radar);
  const lamp = new T.MeshBasicMaterial({ color: 0xffffd9, toneMapped: false });
  const markers = [];
  for (const end of [-1, 1]) {
    const mesh = new T.Mesh(new T.BoxGeometry(3.3, 0.12, 0.77), lamp);
    group.add(mesh);
    markers.push({ mesh, end });
  }
  scene.add(group);
  return { group, radar, markers, updatePapi: approachLights(group) };
}
export function airportTick(dt, p, rides = []) {
  elapsed += dt;
  aircraftTick(elapsed, dt, rides);
  let nearest = null,
    distance = 1850 ** 2;
  for (const site of airportSites) {
    const d = (site.x + 210 - p.x) ** 2 + (site.z - p.z) ** 2;
    if (d < distance) {
      nearest = site;
      distance = d;
    }
  }
  if (!nearest) {
    if (motion) motion.group.visible = false;
    return;
  }
  motion ??= operationSet();
  const { group, radar, markers } = motion;
  group.visible = true;
  group.position.set(nearest.x, 0, nearest.z);
  motion.updatePapi(
    p.y,
    p.z - nearest.z,
    rides.some((r) => r.space && r.glide && r.dynamics),
  );
  radar.rotation.y = elapsed * 1.78;
  const step = Math.floor(((elapsed * 2) % 1) * 8);
  for (const { mesh, end } of markers)
    mesh.position.set(arrivals, 0.19, end * (532 - step * 5));
  if (!flight) {
    const source = rides.find(
      (r) => r.kind === "plane" && r.name.includes("ATR 72"),
    );
    if (!source) return;
    flight = source.g.clone(true);
    flight.visible = true;
    flight.traverse((m) => {
      m.castShadow = false;
    });
    group.add(flight);
  }
  animateAircraft(flight, dt, true);
  circuit(elapsed, pose);
  flight.position.set(pose.x, pose.y, pose.z);
  flight.rotation.set(pose.pitch, pose.yaw, pose.bank, "YXZ");
}
