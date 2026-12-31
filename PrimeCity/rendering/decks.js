import { T, canvas } from "../core.js";
import { hubs } from "../terrain/hubs.js";
const tau = 2 * Math.PI,
  deg = 180 / Math.PI;
const course = (angle) =>
  String(((Math.round(angle * deg) % 360) + 360) % 360).padStart(3, "0");
export function bearing(r) {
  const [name, x, z] = hubs[r.destination ?? 0],
    p = r.root.position;
  const air = r.kind === "plane";
  if(air&&r.airPin){
    const dx=r.airPin.x-p.x,dz=r.airPin.z-p.z
    return {name:r.airPin.name||"Waypoint",dx,dz,angle:Math.atan2(dx,-dz),range:Math.hypot(dx,dz),runway:"PIN"}
  }
  const dx = x + (air ? 435 : -436) - p.x,
    dz = z + (air ? (p.z > z ? 409 : -409) : 181) - p.z;
  return {
    name,
    angle: Math.atan2(dx, -dz),
    range: Math.hypot(dx, dz),
    dx,
    dz,
    runway: p.z > z ? "36" : "18",
  };
}
// The displays share a single dynamic atlas. Glass, shrouds, controls and
// hands are geometric and follow steering and elevator inputs every frame.
export function buildDecks({
  layer,
  wheel,
  part,
  box,
  leather,
  black,
  silver,
  mint,
}) {
  const base = new T.Group(),
    marine = new T.Group(),
    flight = new T.Group();
  layer.add(base);
  base.add(marine, flight);
  const brass = new T.MeshStandardMaterial({
    color: 0xe7b569,
    metalness: 0.44,
    roughness: 0.28,
  });
  const teak = new T.MeshStandardMaterial({ color: 0x662c16, roughness: 0.44 });
  const enamel = new T.MeshStandardMaterial({
    color: 0x384658,
    roughness: 0.56,
  });
  const amber = new T.MeshBasicMaterial({ color: 0xffbd63 });
  const glass = new T.MeshBasicMaterial({
    color: 0x67d1eb,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  });
  const yoke = new T.Group(),
    helm = new T.Group();
  wheel.add(yoke, helm);
  for (const sign of [-1, 1]) {
    // Aircraft yoke and marine helm share the same grip locations.
    box(yoke, 0.046, 0.18, 0.052, 0.019, black, sign * 0.21, 0.016, 0);
    box(yoke, 0.06, 0.052, 0.057, 0.012, enamel, sign * 0.21, 0.106, 0);
    box(
      yoke,
      0.021,
      0.019,
      0.018,
      0.004,
      sign > 0 ? mint : amber,
      sign * 0.205,
      0.109,
      0.03,
    );
    box(
      yoke,
      0.18,
      0.041,
      0.044,
      0.013,
      enamel,
      sign * 0.13,
      -0.063,
      0,
    ).rotation.z = sign * -0.075;
    box(yoke, 0.03, 0.04, 0.035, 0.01, silver, sign * 0.16, -0.065, 0);
    box(
      marine,
      0.047,
      1.55,
      0.062,
      0.009,
      silver,
      sign * 0.66,
      0.23,
      -1.6,
    ).rotation.z = sign * 0.135;
    box(
      marine,
      0.014,
      1.55,
      0.072,
      0.004,
      brass,
      sign * 0.675,
      0.23,
      -1.6,
    ).rotation.z = sign * 0.135;
    box(
      flight,
      0.13,
      1.64,
      0.135,
      0.034,
      enamel,
      sign * 0.84,
      0.19,
      -1.61,
    ).rotation.z = sign * 0.36;
    box(
      flight,
      0.042,
      1.65,
      0.14,
      0.015,
      black,
      sign * 0.774,
      0.19,
      -1.61,
    ).rotation.z = sign * 0.36;
    box(flight, 0.27, 0.078, 0.16, 0.02, enamel, sign * 0.8, -0.197, -1.47);
    for (let k = 0; k < 3; k++)
      box(
        flight,
        0.035,
        0.012,
        0.024,
        0.003,
        k === 2 ? amber : mint,
        sign * (0.735 + 0.062 * k),
        -0.188,
        -1.385,
      );
  }
  part(helm, new T.TorusGeometry(0.212, 0.024, 12, 64), teak, 0, 0, 0);
  part(helm, new T.TorusGeometry(0.211, 0.005, 8, 64), brass, 0, 0, 0.023);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    box(
      helm,
      0.025,
      0.19,
      0.025,
      0.009,
      brass,
      -Math.sin(a) * 0.124,
      Math.cos(a) * 0.124,
      0,
    ).rotation.z = a;
  }
  box(base, 5, 0.65, 0.35, 0.045, leather, 0, -0.59, -1.61);
  box(base, 4, 0.052, 0.27, 0.018, black, 0, -0.268, -1.5);
  box(marine, 4, 0.08, 0.24, 0.018, teak, 0, -0.246, -1.54);
  box(marine, 4, 0.008, 0.26, 0.004, brass, 0, -0.225, -1.54);
  box(flight, 3, 0.12, 0.22, 0.04, enamel, 0, 0.763, -1.54);
  box(flight, 0.46, 0.078, 0.13, 0.022, black, 0, 0.685, -1.55);
  box(flight, 0.62, 0.33, 0.012, 0.006, glass, 0, 0.016, -1.53);
  box(base, 1.82, 0.44, 0.078, 0.021, black, 0, -0.49, -1.42);
  const map = canvas(1600, 368, () => {}),
    c = map.image.getContext("2d");
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  part(
    base,
    new T.PlaneGeometry(1.76, 0.405),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
    0,
    -0.49,
    -1.376,
  );
  const levers = [];
  for (let i = 0; i < 2; i++) {
    const handle = new T.Group();
    base.add(handle);
    handle.position.set(0.78 + i * 0.065, -0.67, -1.19);
    box(handle, 0.024, 0.26, 0.026, 0.009, silver, 0, 0.13, 0);
    box(handle, 0.063, 0.067, 0.086, 0.019, enamel, 0, 0.26, 0);
    box(handle, 0.055, 0.012, 0.086, 0.005, amber, 0, 0.28, 0.003);
    levers.push(handle);
  }
  const hud = canvas(768, 416, () => {}),
    h = hud.image.getContext("2d");
  hud.generateMipmaps = false;
  hud.minFilter = T.LinearFilter;
  part(
    flight,
    new T.PlaneGeometry(0.73, 0.395),
    new T.MeshBasicMaterial({
      map: hud,
      toneMapped: false,
      transparent: true,
      depthWrite: false,
    }),
    0,
    0.006,
    -1.48,
  );
  const text = (str, x, y, size = 28, col = "#cffaff") => {
    c.fillStyle = col;
    c.font = "bold " + size + "px Segoe UI, sans-serif";
    c.fillText(str, x, y);
  };
  const line = (x, y, u, v, col = "#9cd3dd", w = 3) => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  };
  const ring = (x, y, r, col) => {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.strokeStyle = col;
    c.lineWidth = 3;
    c.stroke();
  };
  let due = 0,
    last;
  return function update(r) {
    const air = r.kind === "plane",
      water = r.kind === "boat";
    base.visible = air || water;
    flight.visible = yoke.visible = air;
    marine.visible = helm.visible = water;
    if (!base.visible) return;
    for (const handle of levers)
      handle.rotation.x =
        -0.18 - Math.min(0.8, Math.abs(r.v) / (air ? 90 : 24));
    if (performance.now() < due && last === r) return;
    due = performance.now() + 80;
    last = r;
    const dest = bearing(r),
      heading = course(-r.yaw),
      speed = Math.round(r.speed / 1.852),
      alt = Math.round(r.alt * 3.28084);
    const turn = dest.angle + r.yaw,
      range =
        dest.range > 999
          ? (dest.range / 1000).toFixed(1) + " KM"
          : Math.round(dest.range) + " M";
    const cyan = "#66f9db",
      gold = "#ffce76";
    c.fillStyle = air ? "#091522" : "#061c23";
    c.fillRect(0, 0, 1600, 368);
    c.textAlign = "center";
    for (const x of [450, 1150]) line(x, 0, x, 368, "#36465a", 14);
    text(air ? "AIR SPEED" : "SPEED OVER GROUND", 202, 50, 29, cyan);
    text(speed + " KT", 202, 132, 72, "white");
    text(air ? "ALTITUDE" : "HEADING", 202, 208, 29, cyan);
    text(air ? alt + " FT" : heading + "°", 202, 277, 55, "white");
    text(
      air
        ? r.grounded
          ? "ON GROUND"
          : Math.round(r.climb * 196.85) + " FT/MIN"
        : r.reverse
          ? "ASTERN"
          : "AHEAD",
      202,
      338,
      27,
      gold,
    );
    if (air) {
      c.save();
      c.beginPath();
      c.rect(490, 8, 620, 350);
      c.clip();
      c.translate(800, 183);
      c.rotate(r.root.rotation.z);
      c.translate(0, r.root.rotation.x * 365);
      c.fillStyle = "#226eaa";
      c.fillRect(-600, -640, 1200, 640);
      c.fillStyle = "#966042";
      c.fillRect(-600, 0, 1200, 640);
      for (let i = -5; i <= 5; i++) {
        const len = i ? (i % 2 ? 44 : 80) : 550;
        line(-len, i * 31, len, i * 31, "white", i ? 2 : 5);
      }
      c.restore();
      for (const side of [-1, 1])
        line(800 + side * 38, 182, 800 + side * 158, 182, gold, 9);
      c.fillStyle = "#07132b";
      c.fillRect(715, 8, 170, 55);
      text(heading + "°", 800, 51, 43, cyan);
      h.clearRect(0, 0, 768, 416);
      h.textAlign = "center";
      h.font = "bold 36px monospace";
      h.fillStyle = h.strokeStyle = "#a1ffbc";
      h.shadowColor = "#102d21";
      h.shadowBlur = 5;
      h.shadowOffsetY = 1;
      h.lineWidth = 3;
      h.fillText("HDG " + heading, 384, 51);
      h.fillText(speed + " KT", 98, 210);
      h.fillText(alt + " FT", 669, 210);
      h.fillText(
        dest.name.toUpperCase() +
          "   " +
          range +
          "   " +
          course(dest.angle) +
          "°",
        384,
        375,
      );
      h.beginPath();
      h.arc(384, 200, 14, 0, tau);
      h.moveTo(330, 200);
      h.lineTo(369, 200);
      h.moveTo(399, 200);
      h.lineTo(438, 200);
      h.moveTo(384, 186);
      h.lineTo(384, 168);
      h.stroke();
      hud.needsUpdate = true;
    } else {
      text(dest.name.toUpperCase() + "   /   " + range, 800, 57, 38, gold);
      for (let i = -5; i <= 5; i++)
        text(
          course(-r.yaw + i * 10),
          800 + i * 58,
          114,
          24,
          i ? cyan : "white",
        );
      text("▼", 800, 145, 22, gold);
      text("RUDDER", 800, 224, 24, cyan);
      line(557, 271, 1043, 271);
      line(800, 271, 800 - 235 * r.turn, 271, gold, 18);
      text(Math.abs(Math.round(r.turn * 35)) + "°", 800, 333, 38);
    }
    const rx = 1347,
      ry = 179;
    for (let i = 1; i <= 3; i++) ring(rx, ry, i * 44, "#30716b");
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      line(
        rx + Math.sin(a) * 123,
        ry - Math.cos(a) * 123,
        rx + Math.sin(a) * 134,
        ry - Math.cos(a) * 134,
        cyan,
      );
    }
    const dx = Math.sin(turn),
      dy = -Math.cos(turn);
    line(rx, ry, rx + dx * 108, ry + dy * 108, gold, 5);
    ring(rx + dx * 108, ry + dy * 108, 8, gold);
    text("▲", rx, ry + 9, 30, cyan);
    text(
      (air ? "RWY " + dest.runway : "PORT") + "   " + course(dest.angle) + "°",
      rx,
      351,
      28,
    );
    map.needsUpdate = true;
  };
}
