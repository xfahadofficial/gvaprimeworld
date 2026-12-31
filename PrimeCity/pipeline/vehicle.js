import * as T from "three";
import { extractIslands } from "./islands.js";
const box = (o) => new T.Box3().setFromObject(o),
  vec = () => new T.Vector3();
const yaws = { "-Z": 0, "+Z": Math.PI, "+X": Math.PI / 2, "-X": -Math.PI / 2 };
// Normalize a static Y-up export before binding. Use front/back evidence only
// at the ends of the longitudinal axis. A sidecar overrides uncertain results.
export function alignVehicle(source, meta = {}) {
  const root = new T.Group();
  root.add(source);
  root.updateMatrixWorld(true);
  const bounds = box(source),
    size = bounds.getSize(vec()),
    center = bounds.getCenter(vec());
  const axis = size.x > size.z ? "x" : "z";
  if (!(size[axis] > 0 && Number.isFinite(size[axis])))
    throw Error("Empty car bounds");
  let evidence = 0;
  source.traverse((n) => {
    const name = n.name.toLowerCase();
    const front =
      /front|head.?light|head.?lamp|bonnet|wheel[_ .-]?(fl|fr|lf|rf)/.test(
        name,
      );
    const rear =
      /rear|tail.?light|exhaust|trunk|wheel[_ .-]?(rl|rr|lr|bl|br)/.test(name);
    if (front === rear) return;
    const dx = (box(n).getCenter(vec())[axis] - center[axis]) / size[axis];
    if (Math.abs(dx) > 0.14) evidence += Math.sign(dx) * (front ? 1 : -1);
  });
  const forward =
    meta.forward || (evidence > 0 ? "+" : "-") + axis.toUpperCase();
  const carrier = new T.Group();
  root.add(carrier);
  carrier.add(source);
  carrier.rotation.y = yaws[forward];
  carrier.scale.setScalar((meta.length || 4.65) / size[axis]);
  root.updateMatrixWorld(true);
  const b = box(root),
    c = b.getCenter(vec());
  carrier.position.set(-c.x, -b.min.y, -c.z);
  root.updateMatrixWorld(true);
  root.userData.alignment = {
    forward,
    confidence: meta.forward ? "override" : evidence ? "labelled" : "ambiguous",
  };
  root.traverse((n) => {
    if (n.isMesh) n.castShadow = n.receiveShadow = true;
  });
  return root;
}
// Group the tire and rim in each quadrant. Reject full-width axles, spare
// wheels, body shells and tiny fasteners. Hubs rotate around car-local X.
export function bindWheels(root, explicit = []) {
  root.updateMatrixWorld(true);
  const bounds = box(root),
    s = bounds.getSize(vec()),
    parts = [[], [], [], []],
    accepted = new Set();
  function candidate(n) {
    if (n === root || (!n.isMesh && !n.children.length)) return;
    if (n.isSkinnedMesh || n.isBone) return;
    const tag = explicit.includes(n.name),
      named = /wheel|t[iy]re|rim|roue|felge/i.test(n.name);
    if (!tag && !named && !n.isMesh) return;
    const b = box(n),
      p = b.getCenter(vec()),
      d = b.getSize(vec());
    if (
      !Number.isFinite(p.x) ||
      Math.abs(p.x) < s.x * 0.21 ||
      Math.abs(p.z) < s.z * 0.125 ||
      p.y > s.y * 0.52 ||
      d.x > s.x * 0.39 ||
      d.z > s.z * 0.31
    )
      return;
    const round =
      d.y > s.z * 0.065 && Math.abs(d.z - d.y) < 0.24 * d.y && d.x < d.y * 0.87;
    if (!tag && !(named && d.y > s.z * 0.055) && !round) return;
    parts[(p.z < 0 ? 0 : 2) + (p.x > 0 ? 1 : 0)].push(n);
    accepted.add(n);
  }
  function visit(n) {
    candidate(n);
    if (!accepted.has(n)) for (const child of n.children) visit(child);
  }
  visit(root);
  if (parts.every((list) => !list.length)) extractIslands(root, s, parts);
  return parts.map((list, i) => {
    if (!list.length) return "";
    // Reject incidental round trim beyond the radius of this tire.
    const tire = list
      .map((n) => box(n))
      .filter((b) => {
        const d = b.getSize(vec());
        return b.min.y < 0.13 && Math.abs(d.y - d.z) < 0.16;
      })
      .sort((a, b) => b.getSize(vec()).y - a.getSize(vec()).y)[0];
    if (tire) {
      const center = tire.getCenter(vec()),
        radius = tire.getSize(vec()).y * 0.55;
      list = list.filter((n) => {
        const p = box(n).getCenter(vec());
        return (
          Math.abs(p.y - center.y) < radius && Math.abs(p.z - center.z) < radius
        );
      });
    }
    const g = new T.Group();
    g.name = "GVA_wheel_" + i;
    root.add(g);
    g.updateMatrixWorld(true);
    for (const n of list) g.attach(n);
    return g.name;
  });
}
export function fallbackCar() {
  const root = new T.Group(),
    paint = new T.MeshStandardMaterial({
      color: 0x1b8199,
      metalness: 0.55,
      roughness: 0.32,
    });
  function add(geo, mat, x, y, z, name) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.name = name;
    root.add(m);
    return m;
  }
  add(new T.BoxGeometry(1.78, 0.59, 4.4), paint, 0, 0.63, 0, "body");
  add(
    new T.BoxGeometry(1.54, 0.55, 2.22),
    new T.MeshStandardMaterial({ color: 0x20354c }),
    0,
    1.12,
    0.16,
    "glass",
  );
  for (const x of [-0.85, 0.85])
    for (const z of [-1.4, 1.4])
      add(
        new T.CylinderGeometry(0.34, 0.34, 0.24, 24),
        new T.MeshStandardMaterial({ color: 0x191922 }),
        x,
        0.34,
        z,
        (z < 0 ? "front" : "rear") + "_tire",
      ).rotation.z = Math.PI / 2;
  root.userData.fallback = true;
  return root;
}
