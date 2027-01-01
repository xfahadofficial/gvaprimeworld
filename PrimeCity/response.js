import {announce} from "./soundscape.js";
import { streetRoute } from "./terrain/guidance.js";
import { patrolContact, repair } from "./damage.js";
import { R, V, world, pressed } from "./core.js";
import { watching, monitor } from "./surveillance.js";
import { heat, route } from "./dispatch.js";

const eye = new V(),
  direction = new V();
const officer = (a) => a.type === "police" || a.type === "officer" || a.siren;
// Keep ray targeting available while excluding police from character motion.
const passThrough = new Set();
export const nonBlocking = (collider) => passThrough.has(collider.handle);
function visible(a, p, range) {
  const q = a.m.position;
  if (q.distanceToSquared(p) > range * range) return false;
  eye.set(q.x, q.y + 1.48, q.z);
  direction.set(p.x, p.y + 1.12, p.z).sub(eye);
  const distance = direction.length();
  return !world.castRay(
    new R.Ray(eye, direction.normalize()),
    distance,
    true,
    R.QueryFilterFlags.ONLY_FIXED,
  );
}
function pose(a, name, duration = 2.2) {
  a.timer = a.duration = duration;
  a.reaction = name;
}
export function report(actors, p, victim, melee = false) {
  let direct = !!(victim && officer(victim)) || !!watching(p),
    witness = !!victim;
  for (const a of actors) {
    if (!visible(a, p, melee ? 16 : 42)) continue;
    if (officer(a)) direct = true;
    if (a.type !== "npc") continue;
    witness = true;
    if (!a.flee && !a.timer) pose(a, "Flinch", 0.85);
    a.flee = 6;
  }
  if (direct || witness || heat.stars)
    heat.report(p, victim ? (officer(victim) ? 3 : melee ? 1 : 2) : 1, direct);
}

// Route at 5 Hz. Kinematic actors integrate their heading on every physics tick.
export function chaseTarget(a, dt, destination = heat.last) {
  a.repath = (a.repath || 0) - dt;
  if (a.repath <= 0) {
    const p = a.m.position;
    const district = p.x > 475;
    const path = district ? streetRoute(p, destination) : route(p, destination);
    // Avoid steering back to the snapped vertex behind the cruiser.
    if (district && path.length > 1) path.shift();
    a.goal =
      path.find((q) => Math.hypot(q.x - p.x, q.z - p.z) > 4) || destination;
    a.repath = district ? 0.48 : 0.2;
  }
  return a.goal;
}
let sample = 0,
  spotted = false,
  contact = null,
  lastTalk = 0;
export function response(dt, p, s, actors, notify) {
  passThrough.clear();
  for (const a of actors) if (officer(a)) passThrough.add(a.collider.handle);
  if (s.inside && pressed.has("KeyT") && s.vehicleKey) {
    if (s.vehicleHealth < 100) notify("Vehicle recovered and repaired");
    repair(s);
  }
  monitor(dt, p, s, notify);
  if (pressed.has("KeyK")) sample = 0;
  sample -= dt;
  lastTalk = Math.max(0, lastTalk - dt);
  if (sample <= 0 || pressed.has("KeyH") || pressed.has("KeyN")) {
    sample = 0.125;
    spotted = false;
    contact = null;
    let closest = 4.5,
      neighbor;
    for (const a of actors) {
      if (officer(a)) {
        if (!heat.stars && !heat.delay) continue;
        const range = s.stealth || s.cover ? 11 : s.inside ? 53 : 34;
        if (!visible(a, p, range)) continue;
        spotted = true;
        if (a.m.position.distanceToSquared(p) < (a.siren ? 5 : 2.2) ** 2)
          contact = a;
      } else if (
        !s.inside &&
        a.type === "npc" &&
        !a.flee &&
        visible(a, p, closest)
      ) {
        closest = a.m.position.distanceTo(p);
        neighbor = a;
      }
    }
    s.talk = !!neighbor;
    if (neighbor && !lastTalk && !s.move && !s.transitioning) {
      const delta = direction.copy(neighbor.m.position).sub(p);
      const facing =
        -Math.sin(s.yaw) * delta.x - Math.cos(s.yaw) * delta.z >
        0.74 * delta.length();
      if (s.aim && !s.unarmed && facing) {
        pose(neighbor, "Hands up", 1.52);
        neighbor.flee = 5;
        heat.report(p, 1);
        notify("Easy! I'm leaving.");
      } else if (pressed.has("KeyH") || pressed.has("KeyN")) {
        const rude = pressed.has("KeyN");
        neighbor.mood = (neighbor.mood || 0) + (rude ? -1 : 1);
        if (neighbor.mood < -1) {
          neighbor.flee = 5;
          notify("That's enough. Leave me alone.");
        } else {
          pose(neighbor, rude ? "Shrug" : "Wave");
          const answer=(
            rude
              ? "What's your problem?"
              : neighbor.mood > 1
                ? "Good to see you again!"
                : "Hey! Try the courier job on your phone."
          );
          notify(answer);announce(answer);neighbor.speaking=2.1;
        }
        lastTalk = 1.2;
      }
    }
  }
  if (heat.tick(dt, p, spotted || !!s.camera) === "clear")
    notify("Lost the patrol");
  s.wanted = heat.stars;
  const inReach =
    contact &&
    passThrough.has(contact.collider.handle) &&
    contact.m.position.distanceToSquared(p) < (contact.siren ? 5 : 2.2) ** 2;
  patrolContact(s, dt, inReach);
}
