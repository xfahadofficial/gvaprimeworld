import { Quaternion, Vector3 } from "three";
import { fitShell } from "./rendering/impact.js";
// Vehicle damage is stored per active chassis (or ride for remountable vehicles).
// Sample before and after Jolt's solve. Player input, gear changes, teleporting,
// suspension and cannon recoil all happen before the first sample.
const condition = new WeakMap();
const protection = { bike: 1.35, tank: 0.37, boat: 0.9, plane: 1.16 };
const clamp = (value, ceiling = 1) => Math.max(0, Math.min(ceiling, value));
function status(key) {
  let record = condition.get(key);
  if (!record) {
    record = { integrity: 100, grace: 0 };
    condition.set(key, record);
  }
  return record;
}
// A parked vehicle keeps its damage across chassis replacement.
export function bindShell(chassis, model, length) {
  const record = status(model);
  record.zones ??= fitShell(model, length);
  condition.set(chassis, record);
  return record;
}
const impulse = new Vector3(),
  rotation = new Quaternion();
function markPanels(record, chassis, ride, v, loss) {
  if (
    !record.zones &&
    ride?.root &&
    ["traffic", "bike", "tank"].includes(ride.kind)
  )
    record.zones = fitShell(
      ride.root,
      ride.length ||
        (ride.kind === "bike" ? 2.05 : ride.kind === "tank" ? 6 : 4.5),
      true,
    );
  if (!record.zones) return;
  impulse.set(record.x - v.x, record.y - v.y, record.z - v.z);
  impulse.applyQuaternion(rotation.copy(chassis.rotation()).invert());
  const side = Math.abs(impulse.x) > Math.abs(impulse.z);
  const face = side ? (impulse.x < 0 ? "z" : "w") : impulse.z > 0 ? "y" : "x";
  record.zones[face] = clamp(record.zones[face] + 0.095 + (0.93 * loss) / 100);
}
export function repair(s) {
  if (!s.vehicleKey) return;
  const record = status(s.vehicleKey);
  record.integrity = 100;
  record.zones?.set(0, 0, 0, 0);
  record.grace = 0.45;
  s.vehicleHealth = 100;
  s.impact = 0;
}
export function hurt(s, amount, cause) {
  if (s.health <= 0 || amount <= 0) return;
  s.unharmed = 0;
  s.health = Math.max(0, s.health - amount);
  if (!s.health) s.downCause = cause;
}
export function recover(s) {
  if (s.downCause === "crash") repair(s);
  s.downCause = "";
  s.arrest = 0;
  s.impact = 0;
  s.vehicleKey = null;
  s.unharmed = 0;
}
// Arrest depends only on sustained close contact and slow movement.
// A high-speed pass can cost life, never velocity, steering or control.
export function patrolContact(s, dt, inReach) {
  if (s.health <= 0) return;
  if (s.wanted && inReach) {
    const surrender = !s.inside && s.move === "Hands up";
    const stopped = !s.inside || s.vehicleSpeed < 1.8;
    s.arrest = surrender ? 1 : stopped ? clamp((s.arrest || 0) + dt / 2.8) : 0;
    hurt(s, s.arrest >= 1 ? s.health : dt * (9 + 3 * s.wanted), "police");
  } else {
    s.arrest = 0;
    s.unharmed = (s.unharmed || 0) + dt;
    if (!s.wanted && s.unharmed > 6)
      s.health = Math.min(100, s.health + dt * 6);
  }
}
export function startImpact(s, chassis, ride, dt) {
  s.impact = Math.max(0, (s.impact || 0) - dt / 0.45);
  if (!s.inside || !chassis) {
    s.vehicleSpeed = 0;
    s.vehicleKey = null;
    return;
  }
  const key = ride || chassis;
  const record = status(key);
  s.vehicleKey = key;
  s.vehicleHealth = record.integrity;
  record.grace = Math.max(0, record.grace - dt);
  const v = chassis.linvel();
  // Damaged drivetrains lose efficiency. Do not alter the flight model.
  if (record.integrity < 55 && ride?.kind !== "plane") {
    const factor = Math.exp(-dt * (55 - record.integrity) * 0.009);
    v.x *= factor;
    v.z *= factor;
    chassis.setLinvel(v);
  }
  record.x = v.x;
  record.y = v.y;
  record.z = v.z;
  return record;
}
export function finishImpact(s, chassis, ride, record, dt) {
  if (!record) return;
  const v = chassis.linvel();
  s.vehicleSpeed = Math.hypot(v.x, v.z);
  if (record.grace > 0) return;
  const delta = Math.hypot(
    v.x - record.x,
    v.y - record.y + dt * 9.81,
    v.z - record.z,
  );
  if (delta < 3.5) return;
  const scale = protection[ride?.kind] ?? 1;
  const loss = clamp((delta - 2) ** 1.38 * 0.72 * scale, 100);
  record.integrity = clamp(record.integrity - loss, 100);
  record.grace = 0.28;
  markPanels(record, chassis, ride, v, loss);
  s.vehicleHealth = record.integrity;
  s.impact = clamp(delta / 30);
  s.impactId = (s.impactId || 0) + 1;
  const exposure = ride?.kind === "bike" ? 0.78 : 0.39;
  hurt(
    s,
    record.integrity <= 0 ? s.health : Math.max(0, loss - 8) * exposure,
    "crash",
  );
}

let conditionBar, lastCaption, lastColor, lastPercent;
export function damageHUD(s) {
  if (!conditionBar) {
    conditionBar = document.createElement("div");
    conditionBar.id = "condition";
    conditionBar.style.cssText =
      "position:absolute;pointer-events:none;bottom:1.6%;left:3%;width:min(15vw,178px);font:800 clamp(9px,.84vw,12px) Arial;letter-spacing:.06em;text-shadow:0 1px 3px #090b19;white-space:nowrap;text-align:center;padding-bottom:3px;background-repeat:no-repeat;background-position:left bottom;";
    document.getElementById("vitals").after(conditionBar);
  }
  const integrity = Math.ceil(s.vehicleHealth ?? 100);
  const life = Math.ceil(s.health);
  const injured = life < 100;
  const warning = s.arrest > 0;
  const caption = warning
    ? "ARREST  " + Math.floor(s.arrest * 100) + "%"
    : s.inside
      ? "HP " +
        life +
        "  ·  " +
        (integrity < 55 ? "T REPAIR " : "BODY ") +
        integrity +
        "%"
      : injured
        ? "HEALTH  " + life + "%"
        : "";
  const color =
    warning || life <= 30
      ? "#ff7c8b"
      : s.inside && integrity < 55
        ? "#ffda84"
        : "#caffec";
  if (caption !== lastCaption) {
    conditionBar.textContent = lastCaption = caption;
    lastPercent = -1;
  }
  const percent = warning
    ? Math.floor(s.arrest * 100)
    : s.inside
      ? integrity
      : life;
  if (percent !== lastPercent) {
    conditionBar.style.backgroundImage =
      s.inside || warning
        ? "linear-gradient(90deg,currentColor " +
          percent +
          "%,#12192ccc " +
          percent +
          "%)"
        : "none";
    conditionBar.style.backgroundSize = "100% 2px";
    lastPercent = percent;
  }
  if (color !== lastColor) conditionBar.style.color = lastColor = color;
}
