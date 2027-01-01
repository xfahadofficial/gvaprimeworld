import { steeringAngle } from "./column.js";
import { holdWheel } from "./hands.js";
import { buildDecks } from "./decks.js";
import { T, renderer, canvas } from "../core.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
// Render independently of exterior shells that have opaque glass or no interior.
const layer = new T.Scene(),
  eye = new T.PerspectiveCamera(54, 1, 0.03, 4),
  wheel = new T.Group();
const light = new T.DirectionalLight(0xffdec2, 3);
light.position.set(-3, 6, 4);
layer.add(light, wheel, new T.HemisphereLight(0xc1d9ff, 0x775041, 2));
const leather = new T.MeshStandardMaterial({
  color: 0x171a22,
  roughness: 0.69,
});
const silver = new T.MeshStandardMaterial({
  color: 0x929ba7,
  metalness: 0.44,
  roughness: 0.31,
});
const black = new T.MeshStandardMaterial({ color: 0x07090f, roughness: 0.45 });
const mint = new T.MeshBasicMaterial({ color: 0x54f6de });
function part(parent, g, mat, x, y, z) {
  const m = new T.Mesh(g, mat);
  parent.add(m);
  m.position.set(x, y, z);
  return m;
}
const box = (p, w, h, d, r, m, x, y, z) =>
  part(p, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z);
box(layer, 5, 0.49, 0.48, 0.072, leather, 0, -0.518, -1.54);
box(layer, 5, 0.009, 0.04, 0.004, mint, 0, -0.352, -1.304);
box(layer, 5, 0.016, 0.06, 0.006, silver, 0, -0.376, -1.305);
box(layer, 0.77, 0.38, 0.2, 0.08, black, 0, -0.393, -1.27);
box(layer, 0.79, 0.043, 0.24, 0.02, leather, 0, -0.235, -1.27);
for (const s of [-1, 1]) {
  box(layer, 0.46, 0.135, 0.08, 0.028, black, s * 0.69, -0.452, -1.26);
  for (let i = 0; i < 5; i++)
    box(
      layer,
      0.408,
      0.008,
      0.02,
      0.003,
      silver,
      s * 0.69,
      -0.407 - 0.022 * i,
      -1.212,
    );
  box(
    wheel,
    0.164,
    0.055,
    0.035,
    0.014,
    silver,
    s * 0.135,
    -0.024,
    0,
  ).rotation.z = s * 0.23;
  box(
    wheel,
    0.158,
    0.044,
    0.036,
    0.012,
    black,
    s * 0.14,
    -0.019,
    0.012,
  ).rotation.z = s * 0.23;
  for (let i = 0; i < 3; i++)
    box(
      wheel,
      0.015,
      0.008,
      0.004,
      0.002,
      i === 1 ? mint : silver,
      s * (0.104 + i * 0.025),
      -0.017,
      0.032,
    );
}
box(wheel, 0.047, 0.17, 0.027, 0.01, silver, 0, -0.136, 0);
part(wheel, new T.TorusGeometry(0.212, 0.023, 12, 72), leather, 0, 0, 0);
part(wheel, new T.TorusGeometry(0.19, 0.003, 6, 64), silver, 0, 0, 0);
part(
  wheel,
  new T.TorusGeometry(0.212, 0.024, 12, 6, 0.087),
  mint,
  0,
  0,
  0,
).rotation.z = Math.PI / 2 - 0.044;
const carRim = [...wheel.children];
box(wheel, 0.19, 0.14, 0.085, 0.043, leather, 0, -0.024, 0.022);
// The supplied square crest is recessed into the rotating steering boss.
const emblem = new T.TextureLoader().load("/branding/steering.png");
emblem.colorSpace = T.SRGBColorSpace;
emblem.anisotropy = 4;
part(wheel, new T.RingGeometry(0.068, 0.072, 48), silver, 0, -0.019, 0.068);
part(
  wheel,
  new T.PlaneGeometry(0.144, 0.144),
  new T.MeshBasicMaterial({
    map: emblem,
    transparent: true,
    toneMapped: false,
  }),
  0,
  -0.019,
  0.069,
);
wheel.position.set(0, -0.342, -1.0);
let currentHands;
const screen = canvas(768, 224, () => {}),
  ctx = screen.image.getContext("2d");
const cluster = part(
  layer,
  new T.PlaneGeometry(0.675, 0.169),
  new T.MeshBasicMaterial({ map: screen, toneMapped: false }),
  0,
  -0.333,
  -1.159,
);
const pillars = [-1, 1].map((s) => {
  const m = box(layer, 0.098, 1.65, 0.1, 0.038, leather, 0, 0.1, -1.24);
  m.rotation.z = s * 0.39;
  return m;
});
const vents = [];
for (const side of [-1, 1]) {
  const hub = part(
    layer,
    new T.TorusGeometry(0.078, 0.012, 8, 32),
    silver,
    side * 0.55,
    -0.403,
    -1.19,
  );
  vents.push(hub);
}
const dashboard = new T.Group();
for (const child of [...layer.children])
  if (child !== wheel && !child.isLight) dashboard.add(child);
layer.add(dashboard);
const updateDeck = buildDecks({
  layer,
  wheel,
  part,
  box,
  leather,
  black,
  silver,
  mint,
});
let previous = "";
export function interior(s, keys) {
  return (
    s.inside &&
    !keys.KeyC &&
    (s.ride
      ? (s.ride.kind === "traffic" ||
          s.ride.kind === "boat" ||
          s.ride.kind === "plane") &&
        s.ride.view === 2
      : s.view === 3)
  );
}
export function drawCabin(d, hands, nativeCab = false) {
  const air = d.kind === "plane",
    marine = d.kind === "boat",
    special = air || marine;
  const model = d.tune?.name || d.name || "Prime";
  const hue =
    Array.from(model).reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 360, 0) /
    360;
  const race = /GT3|P1|R26|MP4|RB22|Evo|Type R/.test(model);
  if (!special) {
    const compact = /Toyota|Honda/.test(model);
    const sport = /SF90|McLaren|Huayra|SLR|Spano/.test(model);
    const width = compact ? 0.84 : race ? 1.03 : sport ? 0.93 : 1.15;
    cluster.scale.set(width, compact ? 0.92 : 1, 1);
    for (const v of vents) v.visible = sport || race;
    for (const [i, p] of pillars.entries())
      p.rotation.z = (i ? 1 : -1) * (race ? 0.53 : compact ? 0.29 : 0.4);
    leather.color.setHSL(hue, 0.18, race ? 0.04 : 0.06);
    silver.color.setHSL(hue, 0.18, 0.63);
    mint.color.setHSL(hue, 0.9, 0.68);
  }
  // Native cabins already contain the wheel. Keep the invisible steering
  // transform for the GLB hands without rendering a second rim or badge.
  wheel.visible = !nativeCab;
  dashboard.visible = !special && !nativeCab;
  for (const m of carRim) m.visible = !special;
  updateDeck(d);
  wheel.position.set(
    nativeCab ? -0.022 : 0,
    air ? -0.377 : marine ? -0.37 : -0.342,
    special ? -1.04 : -1,
  );
  eye.aspect = innerWidth / innerHeight;
  eye.zoom = Math.min(1, eye.aspect / (special ? 1.28 : 0.69));
  eye.updateProjectionMatrix();
  pillars[0].position.x = -0.603 * eye.aspect;
  pillars[1].position.x = 0.603 * eye.aspect;
  wheel.rotation.set(
    -0.2,
    0,
    air ? d.turn * 0.52 : steeringAngle(d),
    "XYZ",
  );
  if (currentHands !== hands) {
    currentHands?.removeFromParent();
    currentHands = hands;
    if (hands) layer.add(hands);
  }
  if (hands) holdWheel(hands, wheel);
  const speed = Math.round(d.speed),
    gear = d.reverse ? "R" : d.gear || 1,
    rpm = Math.round(d.rpm / 100),
    label = [speed, gear, rpm, d.boost].join();
  if (!nativeCab && !special && previous !== label + model) {
    previous = label + model;
    ctx.fillStyle = race ? "#130914" : "#060e16";
    ctx.fillRect(0, 0, 768, 224);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4f8ff";
    ctx.font = "italic 900 95px Arial";
    ctx.fillText(speed, 384, 110);
    ctx.font = "bold 24px Arial";
    ctx.fillStyle = "#91bbc6";
    ctx.fillText("KM/H", 384, 148);
    ctx.fillStyle = "#" + mint.color.getHexString();
    ctx.font = "bold 46px Arial";
    ctx.fillText(gear, 218, 100);
    ctx.font = "bold 23px Arial";
    ctx.fillText(d.boost ? "BOOST" : rpm * 100 + " RPM", 534, 99);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle =
        i < rpm / 2 ? (i > 33 ? "#ff6943" : "#51f9d9") : "#1e313e";
      ctx.fillRect(30 + i * 17, 163, 13, 27);
    }
    ctx.fillStyle = "#" + mint.color.getHexString();
    ctx.font = "bold 19px Arial";
    ctx.fillText(
      model.toUpperCase() + "   /   " + (race ? "TRACK" : "ROAD"),
      384,
      217,
    );
    if (d.tune) {
      ctx.fillStyle = "#c6def7";
      ctx.font = "20px Arial";
      ctx.fillText(
        (d.tune.estimated ? "EST " : "") + d.tune.maxKmh + " MAX",
        115,
        111,
      );
    }
    screen.needsUpdate = true;
  }
  const clear = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(layer, eye);
  renderer.autoClear = clear;
}
