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

// Use the surveyed facade for the entry, with a glass pavilion under the Eiffel arch.
function entrance(t) {
  const pos = t.model.position;
  let z = t.name === "Tokyo Tower" ? 20 : t.name === "Burj Khalifa" ? 25 : 5;
  if (t.name === "Burj Khalifa") {
    t.model.updateWorldMatrix(true, true);
    const hit = new T.Raycaster(
      new V(pos.x, 1.55, pos.z + 110),
      new V(0, 0, -1),
      0,
      110,
    ).intersectObject(t.model, true)[0];
    if (hit) z = hit.point.z - pos.z;
  }
  const gate = new T.Group();
  gate.position.set(pos.x, 0, pos.z + z + 0.75);
  const dark = new T.MeshStandardMaterial({
    color: 0x142439,
    roughness: 0.35,
    metalness: 0.56,
  });
  const gold = new T.MeshBasicMaterial({ color: t.color });
  const glass = new T.MeshStandardMaterial({
    color: 0x39657a,
    transparent: true,
    opacity: 0.7,
    metalness: 0.25,
    roughness: 0.2,
  });
  function part(mat, w, h, d, x, y, z) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    gate.add(mesh);
    return mesh;
  }
  const leaves = [];
  for (const side of [-1, 1]) {
    part(dark, 0.45, 3.4, 1.5, side * 1.98, 1.7, -0.18);
    part(gold, 0.058, 3, 0.1, side * 1.74, 1.5, 0.55);
    leaves.push(part(glass, 1.72, 2.95, 0.05, 0.86 * side, 1.5, 0.4));
  }
  part(dark, 5, 0.16, 2, 0, 3.65, 0.12);
  part(gold, 4.9, 0.035, 0.04, 0, 3.56, 1.12);
  const tex = document.createElement("canvas");
  tex.width = 1024;
  tex.height = 144;
  const ctx = tex.getContext("2d");
  ctx.fillStyle = "#0a1929";
  ctx.fillRect(0, 0, 1024, 144);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffde9b";
  ctx.font = "bold 55px Arial";
  ctx.fillText(t.name.toUpperCase(), 512, 64);
  ctx.fillStyle = "white";
  ctx.font = "30px Arial";
  ctx.fillText("OBSERVATION   /   " + t.height + " M", 512, 116);
  const map = new T.CanvasTexture(tex);
  map.colorSpace = T.SRGBColorSpace;
  part(new T.MeshBasicMaterial({ map }), 4.36, 0.62, 0.1, 0, 3.26, 0.58);
  scene.add(gate);
  t.gate = gate;
  t.leaves = leaves;
}
export function towerStart(name) {
  const t = towers.find((t) => t.name === name);
  if (!t) return null;
  t.model ??= scene.getObjectByName(name);
  if (!t.model) return null;
  if (!t.gate) entrance(t);
  const p = t.gate.position.clone();
  p.z += 4.4;
  p.y = 0.01;
  return p;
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
  // Finish materials and detailing vary by tower.
  const dubai = t.name === "Burj Khalifa",
    paris = t.name === "Eiffel Tower";
  const stone = new T.MeshStandardMaterial({
    color: dubai ? 0xd5c5ae : paris ? 0x532d1e : 0x732221,
    roughness: 0.32,
  });
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9,
      x = Math.sin(a),
      z = Math.cos(a);
    if (z < -0.87) continue;
    if (dubai) {
      put(
        lobby,
        new T.CylinderGeometry(0.12, 0.24, 3.55, 12),
        stone,
        x * 5,
        1.77,
        z * 5,
      );
      put(
        lobby,
        new T.CylinderGeometry(0.06, 0.09, 3.54, 10),
        brass,
        x * 4.77,
        1.77,
        z * 4.77,
      );
    } else {
      const strut = box(
        lobby,
        stone,
        0.18,
        3.84,
        0.15,
        x * 5.15,
        1.77,
        z * 5.15,
      );
      strut.rotation.order = "YXZ";
      strut.rotation.y = a;
      strut.rotation.z = (i % 2 ? 1 : -1) * 0.3;
    }
  }
  if (dubai) {
    lobby.name = "Burj • Sky reception";
    // Gold inlay, polished limestone floor and fluted walnut reception desks.
    const walnut = new T.MeshStandardMaterial({
      color: 0x562b1c,
      roughness: 0.38,
    });
    const ivory = new T.MeshStandardMaterial({
      color: 0xf9ead4,
      roughness: 0.17,
      metalness: 0.1,
    });
    put(lobby, new T.CylinderGeometry(5.9, 5.9, 0.035, 64), ivory, 0, 0.012, 0);
    for (const radius of [1.5, 1.56, 3.6, 4.85])
      put(
        lobby,
        new T.TorusGeometry(radius, 0.018, 6, 80),
        brass,
        0,
        0.036,
        0,
      ).rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const x = side * 4.15;
      box(lobby, walnut, 0.78, 1.03, 2.9, x, 0.51, 0.25);
      box(lobby, ivory, 0.96, 0.095, 3.08, x, 1.06, 0.25);
      box(lobby, line, 0.04, 0.04, 2.85, x - side * 0.4, 0.9, 0.25);
      for (let i = 0; i < 13; i++)
        box(
          lobby,
          brass,
          0.045,
          0.78,
          0.024,
          x - side * 0.4,
          0.43,
          -1.06 + i * 0.215,
        );
      box(lobby, metal, 0.08, 0.37, 0.61, x, 1.34, 0.22).rotation.z =
        side * 0.19;
      box(lobby, brass, 0.27, 0.1, 0.48, x, 1.15, 0.22);
    }
    const sign = document.createElement("canvas");
    sign.width = 1024;
    sign.height = 128;
    const ctx = sign.getContext("2d");
    ctx.fillStyle = "#171927";
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = "#ffe3a8";
    ctx.textAlign = "center";
    ctx.font = "52px Georgia";
    ctx.fillText("BURJ  KHALIFA    /    SKY  148", 512, 82);
    const tex = new T.CanvasTexture(sign);
    tex.colorSpace = T.SRGBColorSpace;
    box(
      lobby,
      new T.MeshBasicMaterial({ map: tex }),
      3.65,
      0.46,
      0.07,
      0,
      3.14,
      -4.44,
    );
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI) / 18,
        len = 0.18 + 0.6 * (0.5 + 0.5 * Math.sin(a * 3));
      put(
        lobby,
        new T.CylinderGeometry(0.03, 0.045, len, 8),
        line,
        Math.cos(a) * 1.35,
        3.57 - len / 2,
        Math.sin(a) * 1.35,
      );
    }
    for (let i = 0; i < 3; i++)
      put(
        lobby,
        new T.TorusGeometry(1 + i * 0.35, 0.036, 6, 48),
        brass,
        0,
        3.15 + i * 0.13,
        0,
      ).rotation.x = Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    box(lobby, stone, 1.94, 0.14, 0.79, side * 3.1, 0.52, -2.6);
    box(lobby, stone, 1.94, 0.54, 0.13, side * 3.1, 0.8, -2.91);
  }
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
      if (!t.gate) entrance(t);
      const { x, z } = t.gate.position;
      const near = Math.abs(p.x - x) < 2.25 && p.z - z < 5.5 && p.z - z > -0.6;
      t.leaves.forEach(
        (door, i) =>
          (door.position.x =
            (i ? 1 : -1) *
            T.MathUtils.damp(
              Math.abs(door.position.x),
              near ? 2.34 : 0.86,
              9,
              dt,
            )),
      );
      if (!near) continue;
      display(t.name + " · Walk through the doors", "");
      if (
        Math.abs(p.x - x) > 1.48 ||
        p.z - z > 1.12 ||
        !(keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD)
      )
        return false;
      const room = (t.room ??= buildRoom(t));
      visit = {
        t,
        room,
        outside: new V(x, 0.01, z + 2.45),
        yaw: s.yaw,
        pitch: s.pitch,
        phase: "lobby",
        time: 0,
      };
      t.gate.visible = false;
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
  if (lobby && (pressed.delete("Backspace") || p.z - center.z > 3.35)) {
    t.gate.visible = true;
    t.model.visible = true;
    room.root.visible = false;
    p.copy(v.outside);
    s.yaw = Math.PI;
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
