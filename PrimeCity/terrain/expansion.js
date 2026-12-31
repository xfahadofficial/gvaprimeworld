import { T, scene } from "../core.js";
import { quality } from "../quality.js";
import { highway, batch, board, cullRoads } from "./highway.js";
import { raceRoute, rampX } from "./route.js";
import { gates, raceState as r, tickRace } from "./race.js";
import { harbor } from "./harbor.js";
import { initRivals, raceTick, drawRivals } from "./raceScene.js";
let resultTimer = 0;
let gate,
  hud,
  prior = "",
  delay = 0,
  ships;
const path = new Path2D();
for (const p of raceRoute) path.lineTo(p.x, p.z);
for (const side of [-1, 1]) {
  path.moveTo(0, 315 * side);
  for (let z = 315; z <= 560; z += 5) path.lineTo(rampX(z), z * side);
}
export function drawWorldMap(ctx) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#101c2b";
  ctx.lineWidth = 25;
  ctx.stroke(path);
  ctx.strokeStyle = r.active ? "#53edcd" : "#efb76b";
  ctx.lineWidth = 14;
  ctx.stroke(path);
  ctx.fillStyle = "#afc1ce";
  ctx.fillRect(123, 209, 163, 14);
  ctx.fillRect(254, 98, 16, 123);
  const g = gates[r.active ? r.progress + 1 : 0];
  ctx.fillStyle = "#75ffe4";
  ctx.beginPath();
  ctx.arc(g.x, g.z, 9, 0, Math.PI * 2);
  ctx.fill();
  drawRivals(ctx);
  ctx.restore();
}
export function initWorld(actors) {
  initRivals(actors);
  highway();
  ships = harbor();
  gate = new T.Group();
  const material = new T.MeshBasicMaterial({
    color: 0x4bf6d6,
    toneMapped: false,
  });
  for (const side of [-1, 1]) {
    const pole = new T.Mesh(new T.BoxGeometry(0.33, 7, 0.33), material);
    pole.position.set(side * 11.6, 3.5, 0);
    gate.add(pole);
  }
  const line = new T.Mesh(new T.BoxGeometry(23.6, 0.085, 0.75), material);
  line.position.y = 0.09;
  gate.add(line);
  scene.add(gate);
  hud = document.createElement("div");
  hud.id = "trial";
  hud.hidden = true;
  document.body.append(hud);
  try {
    r.best = Number(localStorage.getItem("pacific-best")) || 0;
  } catch {}
  const gantry = batch();
  for (let i = 1; i < gates.length - 1; i++) {
    const p = gates[i];
    if (p.x > 100 && Math.abs(p.z) < 295) continue;
    for (const side of [-1, 1])
      gantry.box(
        p.x + Math.cos(p.yaw) * side * 12,
        p.y + 1.45,
        p.z - Math.sin(p.yaw) * side * 12,
        0.45,
        2.9,
        0.45,
        0x62d8c0,
        p.yaw,
        true,
      );
  }
  gantry.finish();
}
export function updateWorld(dt, p, s, notify) {
  const result = tickRace(
    dt,
    p,
    s.inside &&
      (!s.ride || s.ride.kind === "traffic" || s.ride.kind === "bike"),
  );
  raceTick(result, dt, p, s.vehicleSpeed || 0);
  resultTimer = Math.max(0, resultTimer - dt);
  if (result === "best" || result === "finish") {
    try {
      localStorage.setItem("pacific-best", r.best);
    } catch {}
    resultTimer = 7;
    notify(
      (r.position === 1 ? "Pacific 01 won" : "Finished P" + r.position) +
        " · " +
        r.time.toFixed(2) +
        " s",
    );
  } else if (result === "abandon")
    notify("Race cancelled · return to the gate");
  delay -= dt;
  if (delay > 0 && !result) return;
  delay = 0.09;
  cullRoads(p, [215, 270, 350, 500][quality.level]);
  ships(p);
  const goal = gates[r.active ? r.progress + 1 : 0],
    d = Math.hypot(p.x - goal.x, p.z - goal.z);
  gate.visible = d < 260;
  gate.position.set(goal.x, goal.y, goal.z);
  gate.rotation.y = goal.yaw;
  const results = resultTimer > 0 && r.results;
  hud.hidden = !results && !r.active && (!s.inside || d > 90);
  if (hud.hidden) return;
  const text = results
    ? (results.position === 1
        ? "VICTORY"
        : "FINISH   P" + results.position + " / 4") +
      "   ·   " +
      results.time.toFixed(2) +
      " s" +
      (results.best ? "   ·   NEW BEST" : "") +
      "\n" +
      results.order.join("   /   ")
    : r.active
      ? "P" +
        r.position +
        " / 4    ·    GATE " +
        (r.progress + 1) +
        " / " +
        (gates.length - 1) +
        "    ·    " +
        r.time.toFixed(1) +
        " s    ·    " +
        Math.round(d) +
        " m\n" +
        r.order.join("    /    ")
      : "PACIFIC 01    ·    3 RIVALS    ·    " +
        (r.best ? r.best.toFixed(2) + " s PB" : "4.59 km") +
        "\nDrive north for a rolling start";
  if (prior !== text) hud.textContent = prior = text;
}
