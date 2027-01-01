import { scene, T } from "./core.js";
// Local calendar celebrations; the small point pool is reused each burst.
const calendar = new Map([
  ["12-31", "New Year countdown"],
  ["01-01", "Happy New Year"],
  ["12-25", "Winter Lights"],
  ["02-14", "Valentine’s Night"],
  ["10-31", "Halloween"],
]);
const badge = document.createElement("div");
badge.style.cssText =
  "position:fixed;top:25%;left:50%;transform:translateX(-50%);pointer-events:none;color:#fff5cd;text-shadow:0 2px 8px #181020;font:bold clamp(14px,2vw,32px) Georgia;letter-spacing:.08em;white-space:nowrap";
document.body.append(badge);
let fire,
  stamp = "",
  name = "",
  now = 0,
  next = 0,
  until = 0;
function init() {
  const geo = new T.BufferGeometry(),
    n = 240;
  for (const a of ["position", "color"])
    geo.setAttribute(a, new T.BufferAttribute(new Float32Array(n * 3), 3));
  const mat = new T.PointsMaterial({
    transparent: true,
    vertexColors: true,
    size: 1.35,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  fire = new T.Points(geo, mat);
  fire.frustumCulled = false;
  scene.add(fire);
}
export function holiday(dt, p, s) {
  now += dt;
  if (now >= next) {
    next = now + 2;
    const date = new Date(),
      day = date.toLocaleDateString("sv-SE").slice(5),
      city =
        p.x > 75800
          ? "Tokyo"
          : p.x > 50000
            ? "Paris"
            : p.x > 4400
              ? "Dubai"
              : "Prime";
    const id = city + day;
    if (stamp !== id) {
      stamp = id;
      name =
        calendar.get(day) ||
        {
          "Tokyo02-11": "Foundation Day",
          "Paris07-14": "Bastille Day",
          "Dubai12-02": "UAE National Day",
          "Prime07-04": "Independence Day",
        }[id] ||
        "";
      badge.textContent =
        name + (day === "01-01" ? " " + date.getFullYear() : "");
      until = now + 6;
    }
  }
  const active = name && !s.tower && p.y < 65;
  badge.hidden = !active || now > until;
  if (!active) {
    if (fire) fire.visible = false;
    return;
  }
  if (!fire) init();
  fire.visible = true;
  const cycle = now % 4.8;
  if (
    cycle < dt ||
    !fire.userData.started ||
    fire.position.distanceTo(p) > 320
  ) {
    fire.userData.started = true;
    fire.position.set(
      p.x - 142 * Math.sin(s.yaw),
      95,
      p.z - 142 * Math.cos(s.yaw),
    );
  }
  const { position, color } = fire.geometry.attributes;
  const c = new T.Color();
  for (let j = 0; j < 3; j++) {
    const t = Math.max(0, cycle - j * 0.58),
      r = 31 * (1 - Math.exp(-t * 1.65));
    c.setHSL(
      (j * 0.27 + Math.floor(now / 4.8) * 0.13) % 1,
      0.92,
      0.67,
    ).multiplyScalar(Math.max(0, 1 - t / 3.1) * 3);
    for (let i = 0; i < 80; i++) {
      const h = i / 40 - 1,
        a = i * 2.4,
        b = r * Math.sqrt(1 - h * h),
        k = j * 80 + i;
      position.setXYZ(
        k,
        (j - 1) * 50 + b * Math.cos(a),
        j * 15 + r * h - t * t * 4,
        b * Math.sin(a),
      );
      color.setXYZ(k, c.r, c.g, c.b);
    }
  }
  position.needsUpdate = color.needsUpdate = true;
}
