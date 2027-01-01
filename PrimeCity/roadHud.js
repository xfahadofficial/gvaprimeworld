import { pressed } from "./core.js";
// HUD samples telemetry at the existing UI cadence. The challenge uses simulation time.
const ui = document.createElement("section");
ui.id = "roadHud";
ui.hidden = true;
ui.innerHTML =
  '<canvas width="480" height="440"></canvas><div><small>DRIFT POINTS</small><b>0</b></div><button class="primePause" aria-label="Pause" title="Pause (Esc)"></button><div><small>TIME LEFT</small><b>60 SEC</b></div><canvas width="480" height="260"></canvas><aside><span></span><i></i></aside>';
document.body.append(ui);
const [speed, rev] = ui.querySelectorAll("canvas"),
  [points, remaining] = ui.querySelectorAll("b");
ui.querySelector("button").onclick = () =>
  document.querySelector("#gearMenu").click();
const meter = ui.querySelector("i"),
  info = ui.querySelector("span");
let last = "",
  active = null;
function dial(canvas, value, max, isSpeed) {
  const c = canvas.getContext("2d"),
    start = isSpeed ? 0.73 * Math.PI : Math.PI,
    end = isSpeed ? 2.27 * Math.PI : 2 * Math.PI;
  c.clearRect(0, 0, 480, 440);
  c.save();
  c.translate(240, 234);
  const paint = c.createRadialGradient(0, 0, 30, 0, 0, 226);
  paint.addColorStop(0, "#07171bea");
  paint.addColorStop(0.82, "#17292edc");
  paint.addColorStop(1, "#031316e8");
  c.lineWidth = 4;
  c.strokeStyle = "#44e4ed";
  c.fillStyle = paint;
  c.beginPath();
  c.arc(0, 0, 222, start, end);
  c.closePath();
  c.fill();
  c.stroke();
  const count = isSpeed ? 50 : 45;
  for (let i = 0; i <= count; i++) {
    const a = start + (i / count) * (end - start),
      major = i % 5 === 0;
    c.save();
    c.rotate(a);
    c.strokeStyle = i > count * 0.82 ? "#ff7359" : "#d2faff";
    c.lineWidth = major ? 6 : 2;
    c.beginPath();
    c.moveTo(209, 0);
    c.lineTo(major ? 181 : 197, 0);
    c.stroke();
    c.restore();
    if (major) {
      c.fillStyle = "#e7fcff";
      c.textAlign = "center";
      c.font = "bold 26px Arial";
      c.fillText(
        Math.round((max * i) / count),
        151 * Math.cos(a),
        151 * Math.sin(a) + 9,
      );
    }
  }
  c.save();
  c.rotate(start + (end - start) * Math.min(1, Math.max(0, value / max)));
  c.fillStyle = "#ff3152";
  c.shadowColor = "#ff3152";
  c.shadowBlur = 10;
  c.beginPath();
  c.moveTo(65, -7);
  c.lineTo(203, 0);
  c.lineTo(65, 7);
  c.fill();
  c.restore();
  c.fillStyle = "#051014";
  c.beginPath();
  c.arc(0, 0, 91, 0, 2 * Math.PI);
  c.fill();
  c.textAlign = "center";
  c.fillStyle = "white";
  c.font = "italic 900 " + (isSpeed ? 73 : 43) + "px Arial";
  c.fillText(
    isSpeed ? Math.round(value) : Math.round(1000 * value),
    0,
    isSpeed ? 18 : -12,
  );
  c.fillStyle = "#7df3f2";
  c.font = "bold 24px Arial";
  c.fillText(isSpeed ? "KM/H" : "RPM", 0, isSpeed ? 55 : 15);
  c.restore();
}
export function roadTick(s, d, dt) {
  const car =
    s.inside && (!s.ride || ["traffic", "bike"].includes(s.ride.kind))
      ? s.ride || d
      : null;
  if (!car) {
    active = null;
    return;
  }
  for (const [code, sign] of [
    ["BracketLeft", -1],
    ["BracketRight", 1],
  ])
    if (pressed.has(code)) car.signal = car.signal === sign ? 0 : sign;
  if (active !== car) {
    active = car;
    car.round = 60;
    car.score = 0;
    car.result = 0;
  }
  if (car.result > 0) {
    car.result -= dt;
    if (car.result <= 0) {
      car.score = 0;
      car.round = 60;
    }
  } else if (car.round < 60 || car.speed > 5) {
    car.round = Math.max(0, car.round - dt);
    const slip = car.slip || 0;
    if (slip > 0.13 && car.speed > 22)
      car.score += dt * Math.min(slip, 1) * car.speed * 3;
    if (!car.round) car.result = 4;
  }
}
export function roadUI() {
  const d = active;
  document.body.classList.toggle("racingUI", !!d);
  ui.hidden = !d;
  if (!d) return;
  const v = d.speed || 0,
    rpm = d.engineOff ? 0 : Math.round((d.rpm || 900) / 50) * 50;
  const key = [
    Math.round(v),
    rpm,
    Math.floor(d.score),
    Math.ceil(d.round),
    Math.ceil(d.nitro ?? 100),
    d.gear,
    d.engineOff,
    d.boost,
    d.tune?.name,
    d.signal,
    Math.floor(performance.now() / 450),
  ].join();
  if (key === last) return;
  last = key;
  dial(speed, v, 500, true);
  dial(rev, rpm / 1000, d.kind === "bike" ? 18 : 9, false);
  points.textContent = Math.floor(d.score).toLocaleString();
  remaining.textContent = d.result > 0 ? "FINISH" : Math.ceil(d.round) + " SEC";
  meter.style.width = (d.nitro ?? 100) + "%";
  const flash = d.signal && Math.floor(performance.now() / 450) % 2;
  info.style.color = flash ? "#ffbf64" : "#fff";
  info.textContent =
    (flash ? (d.signal < 0 ? "◀ " : "▶ ") : "") +
    (d.engineOff ? "ENGINE OFF" : d.reverse ? "R" : "D" + (d.gear || 1)) +
    "   ·   " +
    (d.boost ? "N₂O +110" : d.empty ? "REFILL" : "N₂O") +
    "  " +
    Math.ceil(d.nitro ?? 100) +
    "%";
}
