import { fitAircraft } from "./flightRig.js";
import { orbitalHorizon } from "../rendering/horizon.js";
import { orbiterPaint } from "../rendering/orbiter.js";
import { express, coastalHighway } from "./express.js";
import { buildShuttle, buildRocket, stationDeck, deck } from "../orbit.js";

import { T, V, scene, raw, solid, renderer } from "../core.js";
import { register } from "../mobility.js";
import { batch, board } from "./highway.js";
import { hubs } from "./hubs.js";
import { straightLinks } from "./bends.js";
import { buildPort } from "./ports.js";
import { emitter } from "../rendering/light.js";
import { asphaltMaps } from "../rendering/surfaces.js";

// IDs refer to the optimized GLB manifest. Length is in metres, yaw in quarter turns.
const planes = [
  ["atr", "ATR 72-600", 26, 1, 1],
  ["boieng", "Boeing 737", 35, 2, 4],
  ["boeingc", "C-17 Globemaster", 38, 1, 6],
  ["boeingk", "KC-46A Pegasus", 40, 2, 5],
  ["mh-6", "MH-6 Little Bird", 10, 0, 0, true],
  ["ah-64", "AH-64 Apache", 15, 2, 2, true],
  ["grumman", "F-14 Tomcat", 19, -1, 13],
  ["fa-18", "F/A-18E", 18, 2, 14],
  ["northrop", "B-2 Spirit", 16, 1, 10],
  ["orion", "Orion UCAV", 9, 2, 3],
  ["futuristic", "CGPT-14", 19, 2, 18],
  ["orbiter", "Discovery OV-103", 36, 2, 20, true],
];
const fleet = [
  ["animated", "Marina Yacht", 12, -1],
  ["super-yacht", "Super Yacht", 30, 0],
  ["queen", "Queen Zenobia", 56, -1],
];
// Bake the yacht's bind pose once. The external rig has world-space
// bone offsets that invalidate bounds when moved to distant marinas.
function rigidHull(source) {
  const hull = new T.Group(),
    v = new V();
  source.updateMatrixWorld(true);
  source.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geo = mesh.geometry.clone(),
      pos = geo.attributes.position;
    const vertices = new Float32Array(3 * pos.count);
    for (let i = 0; i < pos.count; i++)
      mesh
        .getVertexPosition(i, v)
        .applyMatrix4(mesh.matrixWorld)
        .toArray(vertices, 3 * i);
    geo.setAttribute("position", new T.BufferAttribute(vertices, 3));
    geo.deleteAttribute("skinWeight");
    geo.deleteAttribute("skinIndex");
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    hull.add(new T.Mesh(geo, mesh.material));
  });
  return hull;
}
const fittedBounds = new Map();
const templates = {},
  scenery = [],
  globes = [];
function place(id, length, yaw = 0) {
  const g = new T.Group(),
    pivot = new T.Group(),
    m = templates[id] && templates[id].clone(true);
  if (!m) return;
  pivot.add(m);
  g.add(pivot);
  pivot.rotation.y = (yaw * Math.PI) / 2;
  const key = id + ":" + yaw;
  if (!fittedBounds.has(key))
    fittedBounds.set(key, new T.Box3().setFromObject(pivot, true));
  const box = fittedBounds.get(key),
    size = box.getSize(new V()),
    center = box.getCenter(new V());
  const scale = length / (id === "earth" ? size.y : size.z);
  pivot.scale.setScalar(scale);
  pivot.position.set(-center.x, -box.min.y, -center.z).multiplyScalar(scale);
  return g;
}
function exhibit(g, x, y, z, radius) {
  g.position.set(x, y, z);
  scene.add(g);
  g.visible = false;
  scenery.push({ g, radius });
}
// Use the supplied planet and cloud meshes for the horizon as well as the
// small station displays. Geometry and maps are shared across all launches.
let updateHorizon;
export function rotateEarth(dt, p, ride) {
  for (const { g, radius } of scenery)
    g.visible = g.position.distanceToSquared(p) < radius * radius;
  const flying = ride?.kind === "rocket";
  for (const globe of globes) {
    if (flying) globe.visible = false;
    else if (globe.visible) globe.rotation.y += dt * 0.08;
  }
  updateHorizon?.(
    p,
    flying ? ride.altKm : !ride && Math.abs(p.y - deck) < 4 ? 400 : 0,
    ride,
  );
}
function spaceport(x, z, name) {
  const { box, finish } = batch();
  box(x, 0.024, z, 140, 0.045, 140, 0x33465b);
  for (const side of [-1, 1]) {
    const xx = x + side * 51;
    box(xx, 24, z, 4, 48, 5, 0x873f32, 0, false, 0, true);
    for (let y = 6; y < 49; y += 6) box(xx, y, z, 8, 0.48, 9, 0xe8ae54);
    buildRocket(register, xx - side * 10, z, name, side);
  }
  // Orbital docking ring, crew modules and paired photovoltaic arrays.
  stationDeck(box, board, solid, x, z, name);
  for (const y of [14, deck + 13]) {
    const station = new T.Group(),
      ring = new T.Mesh(
        new T.TorusGeometry(24, 1.35, 10, 64),
        new T.MeshStandardMaterial({ color: 0xe1ecfa, metalness: 0.52 }),
      );
    station.add(ring);
    ring.rotation.x = Math.PI / 2;
    exhibit(station, x, y, z, 950);
    const earth = place("earth", 18);
    if (earth) {
      // Center on the planet rather than the combined Moon and Earth bounds.
      const sphere = earth.getObjectByName("mesh_2");
      if (sphere) {
        const center = new T.Box3()
          .setFromObject(sphere, true)
          .getCenter(new V());
        earth.children[0].position.sub(center).y += 9;
      }
      exhibit(earth, x, y - 9, z, 900);
      globes.push(earth);
    }
  }
  board(
    name.toUpperCase() + "  /  SPACEPORT",
    "W ESCAPE    •    SPACE DOCK    •    S RETURN",
    x,
    5,
    z + 54,
    0,
    22,
    4,
  );
  finish();
}
function port([name, x, z], i) {
  buildPort(x, z, name);
  spaceport(x - 270, z + 320, name);
  // Each city has civil, defence, vertical-lift and orbital departures.
  const roster = [i % 4, (i + 1) % 4, 4 + (i % 2), 6 + (i % 3), 9, 10, 11];
  for (const [j, index] of roster.entries()) {
    const [key, label, length, yaw, power, vtol] = planes[index],
      g = place(key, length, yaw);
    if (!g) continue;
    const px = x + 70 + j * 50,
      pz = z + 290;
    if (key === "orbiter") {
      buildShuttle(register, g, px, pz, name);
      continue;
    }
    fitAircraft(g, key);
    const r = register(
      "plane",
      name + " / " + label,
      {
        g,
        length,
        port: true,
        power,
        vtol,
        prop: new T.Group(),
      },
      px,
      0.025,
      pz,
      3,
      length * 0.72,
    );
    r.gate = new V(px - 2.6, 0.02, pz);
    r.root.visible = false;
  }
  for (const [j, [key, label, length, yaw]] of fleet.entries()) {
    const g = place(key, length, yaw);
    if (!g) continue;
    const pz = z + 110 + j * 75;
    g.position.y = -length * 0.035;
    const r = register(
      "boat",
      name + " / " + label,
      { g, length, ship: j > 0, sailing: [1.2, 1.4, 0.85][j], port: true },
      x - 427 - j * 13,
      -0.83,
      pz,
      Math.min(8, length * 0.2),
      length * 0.85,
    );
    r.gate = new V(x - 397, 0.02, pz);
    r.root.visible = false;
  }
  for (const [j, key] of ["type", "btr-"].entries()) {
    const length = j ? 7.4 : 9,
      g = place(key, length, 2);
    if (!g) continue;
    const turret = new T.Group();
    g.add(turret);
    turret.position.set(0, 1.5, j ? -0.7 : 0.74);
    // Reparent independent turret pieces in the packed exports, keeping
    // each mesh in its bind transform as the hull turns below it.
    g.updateMatrixWorld(true);
    for (const index of j ? [9, 10, 11] : [9, 11, 13, 17, 19]) {
      const mesh = g.getObjectByName("mesh_0_" + index);
      if (mesh?.isMesh) turret.attach(mesh);
    }
    const r = register(
      "tank",
      name + (j ? " / BTR-90M" : " / Type 90 B"),
      { g, length, turret, rollers: [], maxSpeed: j ? 28 : 20 },
      x - 60,
      0.02,
      z + 70 + j * 45,
      3.25,
      6,
    );
    r.burst = emitter(turret, 0xffad36, 3, 3);
    r.burst.position.z = -length * 0.55;
    r.root.visible = false;
  }
}
export async function openWorld() {
  const files = await (await fetch("/world/index.json")).json();
  // Decode once at startup. Three uploads shared maps only when visible.
  for (const id of Object.keys(files)) {
    if (["asphalt", "dubai", "paris"].includes(id)) continue;
    try {
      const source = await raw(new URLSearchParams(location.search).has("high") ? files[id] : "world/" + id + ".glb");
      const m = id === "animated" ? rigidHull(source) : source;
      m.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = !["asphalt", "dubai", "paris", "earth"].includes(id);
        o.receiveShadow = true;
        if (id === "orbiter") o.material = orbiterPaint();
      });
      templates[id] = m;
    } catch (e) {
      console.warn("Skipped " + files[id], e);
    }
  }
  for (const [x, z, w, d] of straightLinks) {
    if (w > 10000) {
      coastalHighway(x, z, w, d);
      continue;
    }
    const geometry = new T.PlaneGeometry(w, d),
      uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) * w) / 320, (uv.getY(i) * d) / 864);
    const road = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ ...asphaltMaps, color: 0x858892 }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, w > d ? 0.016 : 0.02, z);
    scene.add(road);
    solid(x, -0.5, z, w, 1, d);
    express(x, z, w, d);
    const { box, finish } = batch(),
      long = w > d;
    for (let k = -Math.max(w, d) / 2 + 6; k < Math.max(w, d) / 2; k += 12)
      box(
        x + (long ? k : 0),
        0.025,
        z + (long ? 0 : k),
        long ? 6 : 0.25,
        0.01,
        long ? 0.25 : 6,
        0xffd694,
      );
    finish();
  }
  updateHorizon = orbitalHorizon(templates.earth);
  hubs.forEach(port);
}
