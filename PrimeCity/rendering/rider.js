import { camera, V } from "../core.js";

// Helmet camera follows the interpolated frame, including suspension and lean.
const meter = document.createElement("div"),
  offset = new V();
meter.id = "riderMeter";
meter.hidden = true;
meter.innerHTML =
  '<div class="revStrip"><i></i></div><b>0</b><small>KM/H</small><strong>N</strong><span></span>';
document.body.append(meter);
const bar = meter.querySelector("i"),
  speed = meter.querySelector("b"),
  gear = meter.querySelector("strong"),
  rpm = meter.querySelector("span");
let last = "";
export function riderView(r, lookBack) {
  const active = r?.kind === "bike" && r.view === 2 && !lookBack;
  meter.hidden = !active;
  document.body.classList.toggle("riderView", active);
  if (!active) return false;
  const frame = r.root;
  camera.position
    .copy(frame.position)
    .add(offset.set(0, 1.4, 0.08).applyQuaternion(frame.quaternion));
  camera.quaternion.copy(frame.quaternion);
  camera.rotateX(-0.215);
  camera.fov = 75 + Math.min(10, (r.speed || 0) / 30);
  camera.updateProjectionMatrix();
  const km = Math.round(r.speed || 0),
    rev = Math.round((r.rpm || 0) / 50) * 50;
  const g = r.engineOff ? "–" : r.reverse ? "R" : km < 1 ? "N" : r.gear;
  const key = km + " " + rev + " " + g + " " + r.boost;
  if (key !== last) {
    last = key;
    speed.textContent = km;
    gear.textContent = g;
    rpm.textContent = rev.toLocaleString("en-US") + " RPM";
    bar.style.transform =
      "scaleX(" + Math.min(1, rev / (r.redline || 11000)) + ")";
    meter.classList.toggle("boost", !!r.boost);
  }
  return true;
}
