import { T, renderer } from "../core.js";
// Render the near-field window structure independently of the world depth range.
const deck = new T.Scene(),
  eye = new T.PerspectiveCamera(70, 1, 0.01, 5);
const block = new T.BoxGeometry(),
  posts = [];
function panel(x, y, w, h, z, color) {
  const m = new T.Mesh(
    block,
    new T.MeshStandardMaterial({ color, roughness: 0.61 }),
  );
  m.scale.set(w, h, 0.075);
  m.position.set(x, y, z);
  deck.add(m);
  return m;
}
deck.add(new T.HemisphereLight(0xc2ddff, 0x243041, 1.6));
const light = new T.DirectionalLight(0xfff3df, 2.3);
light.position.set(-3, 2, 2);
deck.add(light);
panel(0, 0.7, 8, 0.2, -1, 0x253344);
panel(0, 0.58, 8, 0.055, -1, 0x0c131d);
for (const side of [-1, 1]) {
  const post = new T.Group();
  deck.add(post);
  for (const [w, z, color] of [
    [0.11, -1, 0x0c1015],
    [0.072, -0.96, 0x455262],
    [0.046, -0.94, 0x222934],
  ]) {
    const m = panel(0, 0, w, 1.7, z, color);
    post.add(m);
  }
  post.rotation.z = side * 0.24;
  posts.push(post);
}
panel(0, -0.49, 8, 0.52, -1, 0x192431);
panel(0, -0.24, 8, 0.045, -0.95, 0x10141a);
const canvas = document.createElement("canvas");
canvas.width = 1600;
canvas.height = 470;
const c = canvas.getContext("2d"),
  map = new T.CanvasTexture(canvas);
map.colorSpace = T.SRGBColorSpace;
const screens = new T.Mesh(
  new T.PlaneGeometry(1.12, 0.329),
  new T.MeshBasicMaterial({ map, toneMapped: false }),
);
screens.position.set(0, -0.392, -0.84);
screens.rotation.x = -0.21;
deck.add(screens);
for (const s of [-1, 1])
  for (let j = 0; j < 10; j++) {
    const x = s * (0.61 + j * 0.057);
    panel(x, -0.35, 0.042, 0.072, -0.87, 0x404955);
    panel(x, -0.339, 0.016, 0.053, -0.82, 0x95a2ae);
    panel(x, -0.419, 0.032, 0.014, -0.86, j % 3 ? 0x20c397 : 0xf89b2d);
  }
let last = "";
function redraw(r) {
  const km = r.glide ? r.alt.toFixed(0) : r.altKm.toFixed(0),
    speed = r.glide ? r.speed.toFixed(0) : r.kmps.toFixed(2);
  const tag = [km, speed, r.flight, r.separated, r.tankFree].join();
  if (last === tag) return;
  last = tag;
  c.fillStyle = "#222832";
  c.fillRect(0, 0, 1600, 470);
  const text = (s, x, y, size, color = "#def7ff") => {
    c.fillStyle = color;
    c.font = "bold " + size + "px monospace";
    c.textAlign = "center";
    c.fillText(s, x, y);
  };
  const mint = "#63f5d1";
  for (const x of [275, 800, 1325]) {
    c.fillStyle = "#080d15";
    c.fillRect(x - 253, 14, 506, 442);
    c.strokeStyle = "#475765";
    c.lineWidth = 4;
    c.strokeRect(x - 251, 16, 502, 438);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = "#364555";
      c.fillRect(x - 213 + 55 * i, 403, 42, 28);
    }
  }
  text(r.glide ? "HEIGHT   M" : "ALTITUDE   KM", 275, 78, 36, mint);
  text(km, 275, 175, 84);
  text(r.glide ? "SPEED   KM/H" : "VELOCITY   KM/S", 275, 252, 33, mint);
  text(speed, 275, 349, 78);
  text("OV-103   DISCOVERY", 800, 69, 35);
  c.save();
  c.beginPath();
  c.arc(800, 228, 132, 0, 2 * Math.PI);
  c.clip();
  c.fillStyle = "#174478";
  c.fillRect(660, 86, 280, 270);
  c.fillStyle = "#9b552d";
  c.fillRect(660, 228, 280, 150);
  for (let i = -3; i <= 3; i++) {
    c.fillStyle = "white";
    const w = i === 0 ? 280 : i % 2 ? 62 : 115;
    c.fillRect(800 - w / 2, 226 + 32 * i, w, 4);
  }
  c.restore();
  text("━┛  ┗━", 800, 244, 50, "#ffcf54");
  text(r.manual ? "MANUAL" : "GUIDANCE  /  AUTO", 1325, 78, 35, mint);
  text(r.flight.toUpperCase(), 1325, 162, 56);
  text(r.separated ? "SRB   RELEASED" : "SRB   ATTACHED", 1325, 247, 36, mint);
  text(r.tankFree ? "TANK  RELEASED" : "TANK  ATTACHED", 1325, 310, 36, mint);
  text("V   CHANGE VIEW", 1325, 373, 27, "#f6c376");
  map.needsUpdate = true;
}
export function flightDeck(r) {
  redraw(r);
  eye.aspect = innerWidth / innerHeight;
  eye.updateProjectionMatrix();
  posts.forEach((p, i) => (p.position.x = (i ? 1 : -1) * 0.466 * eye.aspect));
  screens.scale.x = Math.min(1, eye.aspect * 0.96);
  const clear = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(deck, eye);
  renderer.autoClear = clear;
}
