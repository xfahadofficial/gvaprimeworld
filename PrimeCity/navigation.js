import { announce } from "./soundscape.js";
import { venues } from "./terrain/venues.js";
import { chart, hubs, metros } from "./terrain/hubs.js";
import { drawBeach } from "./terrain/beach.js";
import { reliefMap } from "./terrain/stream.js";
import { drawWorldMap } from "./terrain/expansion.js";
import { bend } from "./terrain/atlas.js";
import { keys, pressed } from "./core.js";
const locations = [
  ["Pacific 01", 108, -348, "Race gate"],
  ["Ocean Drive", 3, 57, "Garage"],
  ["Coastal Airstrip", 245, 132, "Airport"],
  ["Port 07", 121, 430, "Freighter"],
  ["Marina", 122, 55, "Launch"],
  ["Ridge tunnel", -820, -315, "Highway"],
  ["Sierra West", -320, 0, "Dirt trail"],
  ["Panzer 08", -6, -24, "Tank"],
  ["Bajaj Pulsar", 7, 71, "Bike"],
  ["Café Azul", -14.45, 27, "Café"],
  ["Sundown", 14.45, 81, "Lounge"],
  ["Palma Market", 14.45, -27, "Market"],
  ["South Beach", 2366, -355, "Ocean Dr"],
  ["Lincoln Rd", 1218, -2220, "Miami Beach"],
  ["Bay Crossing", 460, -216, "Causeway"],
  ["Collins Ave", 2673, -2799, "North"],
  ...hubs.map(([n, x, z]) => [n + " Airport", x, z - 89, "Departures"]),
  ...metros.map((c) => [c.name, c.x, c.z, c.label]),

  ...hubs.flatMap(([n, x, z]) => [
    [n + " Quay", x - 397, z + 185, "Ship port"],
    [n + " Launch", x - 311, z + 320, "Spaceport"],
  ]),
];
import { V } from "./core.js";
import { ramps, bends, straightLinks } from "./terrain/bends.js";
import {
  itinerary,
  advanceRoute,
  distance,
  streetPoint,
  roadsReady,
} from "./terrain/guidance.js";
import { grade } from "./terrain/route.js";
import { stageWest } from "./drive.js";
import { visitRide } from "./player.js";

export function hasWaypoint() {
  return !!pin;
}
let pin,
  plan,
  guidance,
  lastFix,
  lastRoute = 0;
const units = (n) =>
  n > 999 ? (n / 1000).toFixed(1) + " km" : Math.round(n) + " m";
export function resetRoute() {
  pin = null;
  plan = null;
  if (guidance) guidance.hidden = true;
}
function route(p) {
  if (!pin) return;
  lastFix = { x: p.x, z: p.z };
  lastRoute = performance.now();
  plan = itinerary(p, pin);
}
function trace(c, start, limit = Infinity, scale = 1) {
  if (!plan) return;
  c.save();
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  c.moveTo(start.x, start.z);
  for (let i = plan.index + 1; i < plan.line.length; i++) {
    const pt = plan.line[i];
    c.lineTo(pt.x, pt.z);
    if (distance(pt, start) > limit) break;
  }
  c.lineWidth = 7 / scale;
  c.strokeStyle = "#2d1637";
  c.stroke();
  c.lineWidth = 4.2 / scale;
  c.strokeStyle = "#ff74d8";
  c.stroke();
  c.restore();
}
export function drawPin(c, p) {
  if (!pin || !guidance) return;
  const d = distance(p, pin);
  if (d < 8) {
    resetRoute();
    return;
  }
  guidance.hidden = false;
  if (!plan) {
    guidance.textContent = "No connected route · " + units(d);
    return;
  }
  const step = advanceRoute(plan, p);
  if (
    step.gap < 18 &&
    step.next < 60 &&
    plan.spoken !== plan.turn &&
    plan.turn < plan.turns.length
  ) {
    plan.spoken = plan.turn;
    const instruction = step.action.includes("right")
      ? "Turn right"
      : step.action.includes("left")
        ? "Turn left"
        : "Make a U-turn";
    announce(
      step.next < 12
        ? instruction
        : "In " +
            Math.round(step.next / 5) * 5 +
            " metres, " +
            instruction.toLowerCase(),
    );
  }
  const missed =
    step.gap > 22 &&
    performance.now() - lastRoute > 1800 &&
    distance(lastFix, p) > 22;
  if (missed) {
    route(p);
    return;
  }
  const destination = plan.line.at(-1);
  const close = distance(destination, p) < 12;
  if (close && distance(destination, pin) < 18) {
    resetRoute();
    return;
  }
  let label = step.action + "  ·  " + units(step.next);
  if (close) label = "On foot  ·  " + units(d);
  else if (step.gap > 24) label = "Join route  ·  " + units(step.gap);
  if (guidance.textContent !== label) guidance.textContent = label;
  trace(c, step.point, 130);
  const point = close ? pin : destination;
  if (distance(p, point) > 112) return;
  c.beginPath();
  c.arc(point.x, point.z, 6, 0, Math.PI * 2);
  c.fillStyle = "#fd75d9";
  c.fill();
  c.strokeStyle = "#fff";
  c.lineWidth = 1.6;
  c.stroke();
}
// Curves share the exact centre lines used by the driveable road meshes.
export function drawBends(c) {
  c.save();
  c.strokeStyle = "#a5b4bc";
  c.lineCap = "round";
  for (const line of [
    ...bends,
    ...ramps,
    [
      [592, -405],
      [592, -216],
    ],
  ]) {
    c.lineWidth = bends.includes(line) ? 32 : ramps.includes(line) ? 10 : 25;
    c.beginPath();
    for (const [x, z] of line) c.lineTo(x, z);
    c.stroke();
  }
  c.restore();
}
function altitude(x, z) {
  const rise = (t) => 10 * t * t * (3 - 2 * t);
  if (x > 125 && x < 800 && Math.abs(z + 216) < 16)
    return rise(Math.min(1, (x - 125) / 160, (800 - x) / 160));
  if (Math.abs(x - 592) < 65 && z >= -405 && z < -216)
    return rise(Math.min(1, (z + 405) / 142));
  return grade(x);
}
export function navigation(position, state, actors) {
  const el = (id) => document.getElementById(id),
    ui = el("atlas");
  ui.innerHTML = `
  <canvas></canvas>
  <div class="panel"><small>GVA &nbsp; / &nbsp; NAVIGATION</small>
    <h2>Prime World</h2>
    <output></output>
    <div id="trip"><button id="waypoint">Set waypoint</button><button id="goTo">Go to</button></div>
    <button id="unpin">Clear waypoint</button>
    <button id="storyPin" hidden></button><div id="places"></div>
  </div>
  <button id="resume">M &nbsp; / &nbsp; Resume</button>
  <div id="mapZoom"><button id="zoomIn" aria-label="Zoom in">+</button><button id="zoomOut" aria-label="Zoom out">−</button><button id="locate" aria-label="Show player">◎</button></div>
  <div id="legend"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a><span> &nbsp; · &nbsp; Drag to pan &nbsp; · &nbsp; Click to mark</span></div>`;
  guidance = document.createElement("div");
  guidance.id = "directions";
  guidance.hidden = true;
  el("map").after(guidance);
  let animation = 0,
    selected,
    opening = false;
  function select(where) {
    stop();
    selected = where;
    // Retain one-click marking while leaving a separate direct-travel action.
    if(state.ride?.kind==="plane")state.ride.airPin=where;
    pin = where;
    route(position());
  }
  function stop() {
    if (animation) cancelAnimationFrame(animation);
    animation = 0;
    opening = false;
  }
  function reveal() {
    stop();
    const p = position();
    cx = p.x;
    cz = p.z;
    zoom = 235;
    opening = true;
    const start = performance.now();
    function frame() {
      const t = Math.min(
        1,
        Math.max(0, (performance.now() - start - 200) / 1100),
      );
      const ease = t * t * (3 - 2 * t);
      zoom = 235 ** (1 - ease);
      const drift = (1 / zoom - 1 / 235) / (1 - 1 / 235);
      cx = p.x + (52000 - p.x) * drift;
      cz = p.z + (-21500 - p.z) * drift;
      opening = t < 1;
      paint();
      animation = t < 1 ? requestAnimationFrame(frame) : 0;
    }
    frame();
  }
  roadsReady.then((ok) => {
    if (ok && pin) route(position());
    paint();
  });
  const canvas = ui.querySelector("canvas"),
    c = canvas.getContext("2d");
  let cx = 52000,
    cz = -21500,
    zoom = 1,
    ox,
    oy,
    scale,
    drag;
  function paint() {
    if (ui.hidden) return;
    const w = innerWidth,
      h = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    if (
      canvas.width !== Math.round(w * ratio) ||
      canvas.height !== Math.round(h * ratio)
    ) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const left = Math.max(128, Math.min(w * 0.29, 298));
    ox = w * 0.5 + left * 0.5;
    oy = h * 0.5;
    scale = Math.min((w - left - 10) / 109000, (h - 85) / 48000) * zoom;
    const p = position();
    const tx = (x) => ox + (x - cx) * scale,
      tz = (z) => oy + (z - cz) * scale;
    c.fillStyle = "#0a3243";
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(tx(0), tz(0));
    c.scale(scale, scale);
    c.fillStyle = "#203936";
    c.drawImage(reliefMap(), -1024, -1024, 1149, 1920);
    c.fillStyle = "#2c3747";
    c.fillRect(-320, -600, 445, 1200);
    c.fillStyle = "#394955";
    for (let x = -270; x < 94; x += 108)
      for (let z = -486; z < 540; z += 108) {
        if (x > 0 && Math.abs(z) > 220) continue;
        for (const dx of [-19, 19])
          for (const dz of [-19, 19])
            c.fillRect(x + dx - 14, z + dz - 15, 28, 30);
      }
    c.fillStyle = "#465766";
    c.fillRect(181, -200, 26, 400);
    c.fillRect(207, -104, 87, 335);
    for (const z of [370, 490]) c.fillRect(125, z - 13, 83, 26);
    c.fillStyle = "#74828c";
    for (let x = -216; x <= 108; x += 108) c.fillRect(x - 7, -540, 14, 1080);
    for (let z = -540; z <= 540; z += 108) c.fillRect(-216, z - 7, 332, 14);
    c.beginPath();
    c.moveTo(-216, 0);
    for (let x = -320; x >= -1008; x -= 5) c.lineTo(x, bend(x));
    c.strokeStyle = "#96765b";
    c.lineWidth = 9;
    c.stroke();
    drawWorldMap(c);
    drawBeach(c, null, zoom);
    chart(c);
    drawBends(c);
    if (zoom < 12) {
      c.lineCap = "round";
      for (const [color, width] of [
        ["#122930", 4],
        ["#f6be65", 1.8],
      ]) {
        c.strokeStyle = color;
        c.lineWidth = width / scale;
        c.beginPath();
        for (const [x, z, w, d] of straightLinks) {
          const a = w > d ? w / 2 : 0,
            b = d > w ? d / 2 : 0;
          c.moveTo(x - a, z - b);
          c.lineTo(x + a, z + b);
        }
        for (const curve of [...bends, ...ramps]) {
          c.moveTo(...curve[0]);
          for (const point of curve) c.lineTo(...point);
        }
        for (const city of metros) {
          c.moveTo(city.x, city.z + 800);
          c.lineTo(city.x, -1600);
        }
        c.stroke();
      }
    }
    c.strokeStyle = "#b5f4ff10";
    c.lineWidth = 1 / scale;
    c.beginPath();
    for (let a = -44000; a <= 106000; a += zoom < 10 ? 2000 : 200) {
      c.moveTo(-44000, a);
      c.lineTo(106000, a);
      c.moveTo(a, -44000);
      c.lineTo(a, 4200);
    }
    c.stroke();
    if (plan) trace(c, plan.line[plan.index], Infinity, scale);
    c.restore();
    function dot(x, z, color, r) {
      c.beginPath();
      c.arc(tx(x), tz(z), r, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
    }
    c.font = zoom < 6 ? "bold 15px Segoe UI" : "bold 12px Segoe UI";
    c.lineJoin = "round";
    c.lineWidth = 4;
    c.strokeStyle = "#10212b";
    for (const a of actors)
      if (a.type === "traffic")
        dot(
          a.m.position.x,
          a.m.position.z,
          a.siren ? "#ff677e" : "#bbcfd8",
          1.65,
        );
    for (const [i, [name, x, z]] of locations.entries()) {
      if (
        (zoom < 6 && !(i >= 21 && i <= 23)) ||
        (zoom < 2.45 && i >= 7 && i <= 11) ||
        (zoom < 1.5 && [2, 4, 6].includes(i))
      )
        continue;
      if (tx(x) < left - 60 || tx(x) > w + 60 || tz(z) < 0 || tz(z) > h)
        continue;
      dot(x, z, i === 0 ? "#ffee91" : "#70f1df", 4);
      if (
        (zoom < 1.45 && [3, 5, 14, 15, 24].includes(i)) ||
        (zoom < 2 && i === 4)
      )
        continue;
      const lx =
          tx(x) +
          (i === 1 || i === 7 || tx(x) + c.measureText(name).width + 15 > w
            ? -c.measureText(name).width - 15
            : 10),
        ly = tz(z) + (i === 8 ? 16 : i === 3 ? 5 : i === 4 ? -6 : 4);
      c.strokeText(name, lx, ly);
      c.fillStyle = "#fff";
      c.fillText(name, lx, ly);
    }
    if (state.storyTarget) {
      const { x, z, label } = state.storyTarget;
      dot(x, z, "#191f2c", 9);
      dot(x, z, "#ffcf52", 6);
      c.fillStyle = "#ffcf52";
      c.strokeText(label, tx(x) + 12, tz(z) - 11);
      c.fillText(label, tx(x) + 12, tz(z) - 11);
    }
    if (pin) {
      dot(pin.x, pin.z, "#fff", 8);
      dot(pin.x, pin.z, "#fc5ccd", 6);
    }
    c.save();
    c.translate(tx(p.x), tz(p.z));
    c.beginPath();
    c.arc(0, 0, opening ? 23 : 15, 0, Math.PI * 2);
    c.fillStyle = "#58eed644";
    c.fill();
    c.strokeStyle = "#6afce0";
    c.lineWidth = 1.5;
    c.stroke();
    c.strokeStyle = "#10212b";
    c.lineWidth = 3;
    c.rotate(-state.yaw);
    const arrow = new Path2D("M0 -13 L8 10 L0 6 L-8 10 Z");
    c.stroke(arrow);
    c.fillStyle = "#fff";
    c.fill(arrow);
    c.restore();
    ui.querySelector("output").textContent = pin
      ? units(plan ? plan.remaining[plan.index] : distance(p, pin)) +
        " · " +
        pin.name
      : "Choose a place or tap the map";
    for (const id of ["waypoint", "goTo", "unpin"]) el(id).disabled = !pin;
  }
  const iZoom = (x, z) => (Math.abs(x) < 30 && Math.abs(z) < 110 ? 100 : 45);
  for (const v of venues)
    locations.push([v.label, v.door.x, v.door.z, v.name + " · Interior"]);
  for (const c of metros)
    for (const t of c.stops)
      locations.push([t.label, t.start.x, t.start.z, c.name]);
  for (const [name, x, z, kind] of [
    ...locations.slice(21, 24),
    ...locations.slice(34),
    ...locations.slice(0, 21),
    ...locations.slice(24, 34),
  ]) {
    const b = document.createElement("button");
    b.innerHTML = name + "<small>" + kind + "</small>";
    b.onclick = () => {
      select({ name, x, z });
      cx = x;
      cz = z;
      zoom = iZoom(x, z);
      paint();
    };
    el("places").append(b);
  }
  function toggle() {
    if (
      ui.hidden &&
      (!window.ready ||
        ["garage", "collection", "phone", "help", "wheel"].some(
          (id) => !el(id).hidden,
        ))
    )
      return;
    ui.hidden = !ui.hidden;
    document.exitPointerLock();
    document.documentElement.classList.remove("clean");
    for (const k in keys) keys[k] = false;
    pressed.clear();
    drag = null;
    stop();
    if (!ui.hidden) {
      el("storyPin").hidden = !state.storyTarget;
      if (state.storyTarget)
        el("storyPin").textContent = "◆ " + state.storyTarget.label;
      selected = pin;
      if (pin) route(position());
      reveal();
    }
  }
  addEventListener(
    "keydown",
    (e) => {
      if (
        document.querySelector("#options[open]") ||
        e.target?.matches?.("input,textarea")
      )
        return;
      if (
        (e.code === "F4" && !e.altKey) ||
        (e.code === "KeyM" && e.shiftKey) ||
        (e.code === "Escape" && !ui.hidden)
      ) {
        if (!e.repeat) toggle();
        e.stopImmediatePropagation();
        e.preventDefault();
      } else if (!ui.hidden) e.stopImmediatePropagation();
    },
    true,
  );
  el("storyPin").onclick = () => {
    const story = state.storyTarget;
    if (!story) return;
    select({ name: story.label, x: story.x, z: story.z });
    cx = story.x;
    cz = story.z;
    zoom = iZoom(cx, cz);
    paint();
  };
  el("resume").onclick = toggle;
  el("mapLabel").onclick = toggle;
  el("map").onclick = toggle;
  el("waypoint").onclick = () => {
    if (!selected) return;
    toggle();
  };
  el("goTo").onclick = () => {
    if (!selected) return;
    if (
      state.transitioning ||
      state.move ||
      state.wanted ||
      (state.ride && ["rocket", "plane", "boat"].includes(state.ride.kind))
    ) {
      ui.querySelector("output").textContent =
        "Finish your action, exit aircraft or vessels and clear wanted status.";
      return;
    }
    const target = streetPoint(selected);
    if (!target) {
      ui.querySelector("output").textContent = "Roads loading…";
      return;
    }
    const { x, z, yaw } = target,
      y = altitude(x, z) + 0.14;
    if (state.ride) state.ride.dynamics.reset(new V(x, y, z), yaw);
    else if (state.inside) stageWest({ x, y, z, yaw });
    else visitRide({ gate: new V(x + 0.6, y, z), yaw });
    state.yaw = yaw;
    resetRoute();
    selected = null;
    toggle();
  };
  el("locate").onclick = () => {
    stop();
    cx = position().x;
    cz = position().z;
    zoom = 145;
    paint();
  };
  for (const [id, k] of [
    ["zoomIn", 2],
    ["zoomOut", 0.5],
  ])
    el(id).onclick = () => {
      stop();
      zoom = Math.min(400, Math.max(0.65, zoom * k));
      paint();
    };
  el("unpin").onclick = () => {
    if(state.ride?.kind==="plane")state.ride.airPin=null;
    stop();
    selected = null;
    resetRoute();
    paint();
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  addEventListener("resize", paint);
  canvas.onwheel = (e) => {
    e.preventDefault();
    stop();
    const prev = scale;
    const z = zoom;
    zoom = Math.max(0.65, Math.min(260, zoom * Math.exp(-e.deltaY * 0.0015)));
    cx += ((e.clientX - ox) * (1 - z / zoom)) / prev;
    cz += ((e.clientY - oy) * (1 - z / zoom)) / prev;
    paint();
  };
  canvas.onpointerdown = (e) => {
    stop();
    drag = { x: e.clientX, y: e.clientY, cx, cz };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    cx = drag.cx - (e.clientX - drag.x) / scale;
    cz = drag.cz - (e.clientY - drag.y) / scale;
    paint();
  };
  canvas.onpointerup = (e) => {
    if (!drag) return;
    const story = state.storyTarget;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) {
      if (
        story &&
        Math.hypot(
          ox + (story.x - cx) * scale - e.clientX,
          oy + (story.z - cz) * scale - e.clientY,
        ) < 14
      )
        el("storyPin").click();
      else
        select({
          x: (e.clientX - ox) / scale + cx,
          z: (e.clientY - oy) / scale + cz,
          name: "Custom waypoint",
        });
    }
    drag = null;
    paint();
  };
}
