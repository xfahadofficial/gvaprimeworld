import { T, V, scene, camera, keys, pressed } from "../core.js";

// The street entrances double as fast-travel stops. Approaching the
// building itself on foot also opens the lobby prompt.
const towers = [
  ["Burj Khalifa", 555, 0xf5c36a, 62],
  ["Eiffel Tower", 276, 0xffad70, 85],
  ["Tokyo Tower", 250, 0xff644c, 56],
].map(([name, height, color, radius]) => ({ name, height, color, radius }));
export function registerDoor(name, start) {
  const tower = towers.find((t) => t.name === name);
  if (tower) tower.door = start;
}

let visit;
const panel = document.createElement("div");
panel.id = "skyVisit";
panel.style.cssText =
  "position:fixed;z-index:9;top:12%;left:50%;transform:translateX(-50%);width:max-content;max-width:90vw;background:#0b1225ed;color:white;padding:9px 15px;border-radius:10px;border-bottom:2px solid #f6c577;font:600 clamp(10px,1.5vw,14px) system-ui;text-align:center";
panel.innerHTML = "<span></span> <button></button> <button>Exit lobby</button>";
panel.hidden = true;
document.body.append(panel);
const [label, action, exit] = panel.children;
for (const [button, key] of [
  [action, "Enter"],
  [exit, "Backspace"],
]) {
  button.style.cssText =
    "background:#ffe3ae;color:#171831;padding:7px 10px;border:0;border-radius:5px;font:inherit;cursor:pointer";
  button.onpointerdown = (e) => e.stopPropagation();
  button.onclick = (e) => {
    e.stopPropagation();
    button.blur();
    pressed.add(key);
  };
}
function display(text, button, canExit = false) {
  panel.hidden = false;
  if (label.textContent !== text) label.textContent = text;
  action.hidden = !button;
  if (button && action.textContent !== button) action.textContent = button;
  exit.hidden = !canExit;
}
const direction = new V(),
  up = new V(0, 1, 0);
function buildRoom(t) {
  const root = new T.Group(),
    hall = new T.Group(),
    lift = new T.Group();
  root.name = "Sky gallery";
  root.add(hall, lift);
  scene.add(root);
  const metal = new T.MeshStandardMaterial({
      color: 0x243047,
      metalness: 0.52,
      roughness: 0.33,
    }),
    brass = new T.MeshStandardMaterial({
      color: t.color,
      metalness: 0.62,
      roughness: 0.34,
    }),
    line = new T.MeshBasicMaterial({ color: t.color }),
    glass = new T.MeshBasicMaterial({
      color: 0x77dfff,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: T.DoubleSide,
    });
  function put(parent, geometry, material, x, y, z) {
    const obj = new T.Mesh(geometry, material);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  const box = (parent, mat, w, h, d, x, y, z) =>
    put(parent, new T.BoxGeometry(w, h, d), mat, x, y, z);
  const deck = document.createElement("canvas");
  deck.width = deck.height = 1024;
  const ctx = deck.getContext("2d");
  ctx.fillStyle = "#273244";
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.translate(512, 512);
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = "#121d30";
    ctx.fillRect(-1, 0, 2, 512);
    ctx.rotate(Math.PI / 16);
  }
  for (const r of [95, 100, 190, 290, 390, 454, 461, 499]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = r === 461 || r === 100 ? "#ecc999" : "#10192a";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  const map = new T.CanvasTexture(deck);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const tile = new T.MeshStandardMaterial({ map, roughness: 0.46 });
  for (const [parent, r, n] of [
    [hall, 6, 16],
    [lift, 1.65, 8],
  ]) {
    put(parent, new T.CylinderGeometry(r, r, 0.15, n), tile, 0, -0.075, 0);
    put(parent, new T.CylinderGeometry(r, r, 0.16, n), metal, 0, 3.68, 0);
    for (const y of [0.09, 3.48])
      put(
        parent,
        new T.TorusGeometry(r * 0.965, 0.032, 6, n),
        line,
        0,
        y,
        0,
      ).rotation.x = Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const angle = ((i + 0.5) * Math.PI * 2) / n,
        x = Math.sin(angle) * r,
        z = Math.cos(angle) * r;
      box(parent, metal, 0.085, 3.65, 0.085, x, 1.8, z);
    }
    put(
      parent,
      new T.CylinderGeometry(r, r, 3.6, n, 1, true),
      glass,
      0,
      1.8,
      0,
    );
    put(
      parent,
      new T.TorusGeometry(r * 0.966, 0.045, 6, n),
      brass,
      0,
      1,
      0,
    ).rotation.x = Math.PI / 2;
  }
  // Backlit identification panels face into the gallery.
  const board = document.createElement("canvas");
  board.width = 1024;
  board.height = 160;
  const c = board.getContext("2d");
  c.fillStyle = "#0a1426";
  c.fillRect(0, 0, 1024, 160);
  c.textAlign = "center";
  c.fillStyle = "#ffda9e";
  c.font = "bold 55px Arial";
  c.fillText(t.name.toUpperCase(), 512, 70);
  c.fillStyle = "white";
  c.font = "29px Arial";
  c.fillText(
    "PANORAMA   /   " + t.height + " M     •     PRIME WORLD",
    512,
    126,
  );
  const sign = new T.CanvasTexture(board);
  sign.colorSpace = T.SRGBColorSpace;
  const ink = new T.MeshBasicMaterial({ map: sign });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    put(
      hall,
      new T.PlaneGeometry(3.6, 0.56),
      ink,
      -5.65 * Math.sin(a),
      3.12,
      -5.65 * Math.cos(a),
    ).rotation.y = a;
  }
  const lobby = new T.Group();
  hall.add(lobby);
  put(
    lobby,
    new T.CylinderGeometry(5.94, 5.94, 3.65, 32, 1, true),
    new T.MeshBasicMaterial({ color: 0x1c2940, side: T.BackSide }),
    0,
    1.8,
    0,
  );
  for (const side of [-1, 1]) {
    box(lobby, brass, 1.16, 2.82, 0.15, side * 0.6, 1.41, -4.6);
    box(lobby, line, 0.05, 2.84, 0.08, side * 1.24, 1.42, -4.5);
    box(lobby, metal, 1.9, 0.48, 0.75, side * 3.1, 0.24, -2.6);
  }
  box(lobby, line, 2.52, 0.08, 0.13, 0, 2.83, -4.5);
  box(lobby, metal, 0.42, 0.9, 0.15, 1.65, 1.25, -4.47);
  box(lobby, line, 0.16, 0.16, 0.1, 1.65, 1.34, -4.36);
  return { root, hall, lobby, lift };
}

export function towerStep(dt, s, hero, sync) {
  const p = hero.position;
  if (!visit) {
    panel.hidden = true;
    if (
      s.inside ||
      s.ride ||
      s.transitioning ||
      s.move ||
      s.wanted ||
      s.swimming ||
      p.y > 3
    )
      return false;
    for (const t of towers) {
      const model = (t.model ??= scene.getObjectByName(t.name));
      if (!model) continue;
      const atDoor = t.door && Math.hypot(p.x - t.door.x, p.z - t.door.z) < 10;
      if (
        !atDoor &&
        Math.hypot(p.x - model.position.x, p.z - model.position.z) > t.radius
      )
        continue;

      display(t.name, "Enter · Lobby");
      if (!pressed.delete("Enter")) return false;
      const room = (t.room ??= buildRoom(t));
      visit = {
        t,
        room,
        outside: p.clone(),
        yaw: s.yaw,
        pitch: s.pitch,
        phase: "lobby",
        time: 0,
      };
      model.visible = false;
      room.root.visible = true;
      room.root.position.copy(model.position);
      s.yaw = s.pitch = 0;
      p.copy(room.root.position);
      p.z += 2.4;
      break;
    }
    if (!visit) return false;
  }
  const v = visit,
    { t, room } = v,
    center = room.root.position;
  const lobby = v.phase === "lobby",
    deck = v.phase === "deck";
  if (lobby && pressed.delete("Backspace")) {
    t.model.visible = true;
    room.root.visible = false;
    p.copy(v.outside);
    s.yaw = v.yaw;
    s.pitch = v.pitch;
    sync();
    visit = null;
    s.tower = null;
    panel.hidden = true;
    return true;
  }
  if ((lobby || deck) && pressed.delete("Enter")) {
    v.phase = lobby ? "up" : "down";
    v.time = 0;
    s.pitch = 0.12;
  }
  const moving = v.phase === "up" || v.phase === "down";
  room.hall.visible = !moving;
  room.lift.visible = moving;
  room.lobby.visible = v.phase === "lobby";
  s.yaw += dt * 1.55 * (Number(!!keys.ArrowLeft) - Number(!!keys.ArrowRight));
  s.pitch = T.MathUtils.clamp(
    s.pitch + dt * (Number(!!keys.ArrowDown) - Number(!!keys.ArrowUp)),
    -1.15,
    1.35,
  );
  if (moving) {
    v.time += dt;
    const f = Math.min(1, v.time / 5),
      ease = f * f * (3 - 2 * f);
    center.y = t.height * (v.phase === "up" ? ease : 1 - ease);
    p.copy(center);
    display(
      t.name +
        "   /   " +
        (v.phase === "up" ? "▲" : "▼") +
        "  " +
        Math.round(center.y) +
        " m",
    );
    if (f === 1) {
      v.phase = v.phase === "up" ? "deck" : "lobby";
      s.pitch = v.phase === "deck" ? 0.38 : 0;
      s.yaw = 0;
    }
  } else {
    direction
      .set(+!!keys.KeyD - !!keys.KeyA, 0, +!!keys.KeyS - !!keys.KeyW)
      .normalize()
      .applyAxisAngle(up, s.yaw);
    p.addScaledVector(
      direction,
      dt * (keys.ShiftLeft || keys.ShiftRight ? 4 : 2),
    );
    p.sub(center)
      .clampLength(0, lobby ? 3.45 : 5.38)
      .add(center);
    display(
      t.name +
        (lobby ? "   /   Lobby" : "   /   " + t.height + " m · WASD + arrows"),
      lobby ? "Enter · Lift ↑" : "Enter · Lift ↓",
      lobby,
    );
  }
  s.tower = v.phase;
  sync();
  return true;
}
export function galleryCamera(s, p) {
  if (!visit) return;
  visit.t.model.visible = false;
  camera.position.copy(p);
  camera.position.y += 1.62;
  camera.rotation.set(-s.pitch, s.yaw, 0, "YXZ");
  camera.fov = 76;
  camera.near = 0.045;
  camera.far = 16500;
  camera.updateProjectionMatrix();
  if (p.y > 25) scene.fog.density = Math.min(scene.fog.density, 0.00023);
}
