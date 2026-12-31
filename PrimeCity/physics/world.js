import { startImpact, finishImpact } from "../damage.js";
import { simulation } from "./jolt.js";
export const sim = simulation();
const ghosts = new Map();
let partner;
export function setPartnerCollider(collider) {
  partner = collider;
}
// Driver bodies live only in Jolt. AI and parked objects are kinematic
// collision obstacles with a bounded pool keyed by their query collider.
const seen = new Set();
// Rapier uses capsules for pedestrians. Mirror only civilians in Jolt, keeping
// their proxy upright so a quick turn cannot flick a car sideways.
const pedestrianHalf = { x: 0.29, y: 0.86, z: 0.29 };
const upright = { x: 0, y: 0, z: 0, w: 1 };
function obstacle(c, dt, focus, pedestrian = false) {
  const pos = c.translation();
  if ((pos.x - focus.x) ** 2 + (pos.z - focus.z) ** 2 > 115 ** 2) return;
  seen.add(c);
  const half = pedestrian ? pedestrianHalf : c.halfExtents(),
    rotation = pedestrian ? upright : c.rotation();
  let row = ghosts.get(c);
  if (
    row &&
    (Math.abs(half.z - row.length) > 0.001 ||
      Math.hypot(pos.x - row.x, pos.z - row.z) > 3)
  ) {
    sim.remove(row.body);
    ghosts.delete(c);
    row = null;
  }
  if (!row) {
    row = {
      body: sim.box(half, pos, rotation, { mobile: true }),
      length: half.z,
    };
    ghosts.set(c, row);
  } else sim.move(row.body, pos, rotation, dt);
  row.x = pos.x;
  row.z = pos.z;
}
export function stepWorld(dt, actors, lots, rides, current, state, carBody) {
  seen.clear();
  const chassis = current?.dynamics?.craft || carBody;
  const focus = chassis.translation();
  for (const a of actors) {
    if (a.type === "traffic" && !a.siren) obstacle(a.collider, dt, focus);
    else if (a.type === "npc") obstacle(a.collider, dt, focus, true);
  }
  if (partner) obstacle(partner, dt, focus, true);
  for (const a of lots) obstacle(a.collider, dt, focus);
  for (const a of rides)
    if (a !== current && a.collider) obstacle(a.collider, dt, focus);
  for (const [c, row] of ghosts)
    if (!seen.has(c)) {
      sim.remove(row.body);
      ghosts.delete(c);
    }
  const record = state && startImpact(state, chassis, current, dt);
  sim.step(dt);
  finishImpact(state, chassis, current, record, dt);
}

export function streetFaces(p) {
  // Jolt ignores back-faces. Add a return face just inside street-level walls
  // for recovery/exit positions that start inside a footprint. Leave roofs
  // alone, and keep the visual + Rapier geometry untouched.
  const faces = new Float32Array(p.length * 2);
  faces.set(p);
  let cursor = p.length;
  for (let i = 0; i < p.length; i += 9) {
    if (p[i + 1] !== 0) continue;
    const dx = p[i + 6] - p[i],
      dz = p[i + 8] - p[i + 2],
      length = Math.hypot(dx, dz);
    if (length < 0.01) continue;
    const inset = Math.min(0.1, length / 8);
    for (const j of [i, i + 6, i + 3]) {
      faces[cursor++] = p[j] - (dz * inset) / length;
      faces[cursor++] = Math.min(4, p[j + 1]);
      faces[cursor++] = p[j + 2] + (dx * inset) / length;
    }
  }
  return faces.subarray(0, cursor);
}
