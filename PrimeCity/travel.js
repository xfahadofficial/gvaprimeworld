import { pressed, keys, V } from "./core.js";

import { hubs } from "./terrain/hubs.js";
import { bearing } from "./rendering/decks.js";

const nav = document.createElement("button");
nav.hidden = true;
nav.id = "course";
export const boarding = document.createElement("dialog");
boarding.id = "boarding";
const css = document.createElement("style");
css.textContent = `
/* Keep the instrument cluster clear on narrow displays. */
body.inCab:has(#course:not([hidden])) #map{width:min(11vw,18vh,155px);height:auto;left:2%}
@media(max-aspect-ratio: 5/3){
 body.inCab:has(#course:not([hidden])) #map{bottom:36%;width:min(16vw,16vh)}
}
#course,#boarding{background:#081629ed;color:white;border:1px solid #77e7ed66;font:600 14px system-ui;border-radius:14px}
#course{position:fixed;top:max(14%,72px);left:50%;transform:translateX(-50%);padding:9px 15px;z-index:5;white-space:normal;max-width:90vw;width:max-content;pointer-events:auto;font-size:clamp(10px,1.3vw,14px)}
#boarding{width:min(380px,85vw);padding:22px;box-sizing:border-box;margin:auto;max-height:90vh;overflow:auto}
#boarding::backdrop{background:#031126ad;backdrop-filter:blur(6px)}
#boarding small{color:#8eefdd;letter-spacing:3px}
#boarding button{display:flex;justify-content:space-between;width:100%;background:#fff1;border:0;color:white;padding:14px;margin-top:6px;border-radius:7px;font:inherit}
#boarding button:is(:focus,:hover){background:#97ffdf;color:#002638}
#boarding progress{width:100%;accent-color:#97ffdf}
`;
document.body.append(nav, boarding, css);
let timer,
  click = false,
  refresh = 0;
nav.onclick = () => {
  click = true;
  nav.blur();
};
for (const type of ["pointerdown", "mousedown", "touchstart"])
  for (const e of [nav, boarding])
    e.addEventListener(type, (event) => event.stopPropagation());
function release() {
  pressed.clear();
  for (const k in keys) keys[k] = false;
}
window.addEventListener(
  "keydown",
  (e) => {
    if (boarding.open) e.stopImmediatePropagation();
  },
  true,
);
boarding.onclose = () => {
  cancelAnimationFrame(timer);
  release();
};
function departures(origin, toast, visitRide) {
  release();
  nav.hidden = true;
  document.exitPointerLock?.();
  const [city, x, z] = origin;
  boarding.innerHTML =
    "<small>PRIME AIR &nbsp; / &nbsp; DEPARTURES</small><h2>" +
    city +
    "</h2>Passenger flight · Quick travel";
  for (const hub of hubs) {
    if (hub === origin) continue;
    const [name, X, Z] = hub;
    const b = document.createElement("button");
    b.innerHTML =
      "<span>" +
      name +
      "</span><span>" +
      (Math.hypot(X - x, Z - z) / 1000).toFixed(1) +
      " km ↗</span>";
    b.onclick = () => {
      boarding.innerHTML =
        "<small>PRIME AIR &nbsp; / &nbsp; IN FLIGHT</small><h2>" +
        city +
        " → " +
        name +
        '</h2><progress max="1"></progress>';
      const bar = boarding.querySelector("progress"),
        start = performance.now();
      function advance(t) {
        if (!boarding.open) return;
        bar.value = (t - start) / 2900;
        if (bar.value < 1) {
          timer = requestAnimationFrame(advance);
          return;
        }
        boarding.close();
        visitRide({ gate: new V(X + 32.6, 0.04, Z - 89), yaw: 0 });
        toast("Welcome to " + name);
      }
      timer = requestAnimationFrame(advance);
    };
    boarding.append(b);
  }
  const back = document.createElement("button");
  back.textContent = "Cancel";
  back.onclick = () => boarding.close();
  boarding.append(back);
  boarding.showModal();
}
export function travelTick(s, p, toast, visitRide) {
  const tapped = click;
  click = false;
  const r = s.ride;
  if (s.transitioning || boarding.open) {
    nav.hidden = true;
    return;
  }
  if (r?.kind === "plane" || r?.kind === "boat") {
    const next = tapped || pressed.has("KeyJ");
    if (r.destination == null)
      r.destination =
        (1 + hubs.findIndex(([city]) => r.name.startsWith(city + " /"))) %
        hubs.length;
    if(next){r.airPin=null;r.destination=(r.destination+1)%hubs.length;}
    if (!next && !nav.hidden && performance.now() < refresh) return;
    refresh = performance.now() + 180;
    const d = bearing(r);
    const delta=Math.round(Math.atan2(Math.sin(d.angle+r.yaw),Math.cos(d.angle+r.yaw))*180/Math.PI)
    const turn=Math.abs(delta)<=3?"↑ On course":(delta<0?"↰ Left ":"↱ Right ")+Math.abs(delta)+"°"
    nav.hidden = false;
    nav.textContent =
      "J  ›  " +
      d.name +
      "  ·  " +
      (r.kind === "plane" ? (r.airPin?"Pin":"RWY " + d.runway) : "Port") +
      "  ·  " +
      ((Math.round((d.angle * 180) / Math.PI) + 360) % 360) +
      "°  ·  " +
      (d.range / 1000).toFixed(1) +
      " km · "+turn;
    return;
  }
  const origin =
    !s.inside &&
    !s.move &&
    hubs.find(([, x, z]) => Math.hypot(p.x - x - 32, p.z - z + 89) < 52);
  if (origin && nav.hidden) nav.hidden = false;
  if (!origin && !nav.hidden) nav.hidden = true;
  if (!origin) return;
  const label = "F  ·  " + origin[0] + " departures";
  if (nav.textContent !== label) nav.textContent = label;
  if (tapped || pressed.has("KeyF")) {
    if (s.wanted) toast("Clear your wanted level before boarding");
    else departures(origin, toast, visitRide);
  }
}
