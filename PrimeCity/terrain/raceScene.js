import { prototype } from "./raceModel.js";
import { T, V, canvas, scene } from "../core.js";
import { sim } from "../physics/world.js";
import { at, length, gateZ, grade, east } from "./route.js";
import { gates, raceState as race } from "./race.js";
import { grid, stage, trackPlayer, advance, standings } from "./racers.js";

export const opponents = grid();
const player = { s: 0, speed: 0 };
const models = [];
let residents;
const center = new V();
function build(car, base) {
  const m = base.clone();
  m.name = "Pacific 01 " + car.name;
  const paint = m.getObjectByName("paint") || m;
  paint.material = paint.material.clone();
  paint.material.color.set(car.paint);
  const wheels = m.children.filter((c) => c.name === "wheel");
  const bounds = m.isGroup
    ? new V(1.95, 1.17, 4.61)
    : new T.Box3().setFromObject(m).getSize(new V());
  const tag = new T.Sprite(
    new T.SpriteMaterial({
      map: canvas(192, 50, (c, w, h) => {
        c.fillStyle = "#0c1624";
        c.fillRect(0, 0, w, h);
        c.fillStyle = car.paint;
        c.fillRect(0, 0, 9, h);
        c.font = "bold 32px Arial";
        c.textAlign = "center";
        c.fillText(car.name, w / 2 + 3, 36);
      }),
      depthWrite: false,
      toneMapped: false,
    }),
  );
  tag.position.y = bounds.y + 0.68;
  m.add(tag);
  const lamp = new T.Mesh(
    new T.BoxGeometry(1.38, 0.045, 0.055),
    new T.MeshBasicMaterial({ color: 0xff3230, toneMapped: false }),
  );
  lamp.position.set(0, bounds.y * 0.49, bounds.z * 0.5);
  m.add(lamp);
  m.visible = false;
  scene.add(m);
  return {
    m,
    wheels,
    lamp,
    tag,
    half: new V(bounds.x * 0.47, 0.52, bounds.z * 0.49),
    body: null,
  };
}
export function initRivals(actors) {
  residents = actors;
  const template = prototype(
    actors.find((a) => a.type === "traffic" && !a.siren).m,
  );
  for (const car of opponents) models.push(build(car, template));
}
function display(model, car, p, dt) {
  const { m, tag, half, lamp } = model;
  const racing = race.active && !car.finish;
  const staging = race.armed;
  let distance = Infinity;
  if (racing || staging) {
    const a = at(car.s),
      b = at(car.s + 1);
    const x = a.x + Math.cos(a.yaw) * car.lane,
      z = a.z - Math.sin(a.yaw) * car.lane;
    const slab = a.x > 101 && Math.abs(a.z) < 230 ? 0.016 : 0.052;
    m.position.set(x, grade(x) + slab, z);
    m.rotation.set(
      Math.atan(b.y - a.y),
      a.yaw - Math.atan2(car.shift, Math.max(8, car.speed)),
      0,
      "YXZ",
    );
    distance = m.position.distanceToSquared(p);
  }
  m.visible = distance < 205 ** 2;
  if (m.visible) {
    const width = Math.max(1.38, Math.sqrt(distance) * 0.108);
    tag.visible = distance < 105 ** 2;
    tag.scale.set(width, width * 0.26, 1);
    for (const w of model.wheels) {
      w.rotation.set(
        -car.s / 0.324,
        w.position.z < 0
          ? -Math.atan2(car.shift, Math.max(car.speed, 8)) * 0.23
          : 0,
        0,
        "YXZ",
      );
    }
    lamp.visible = car.braking;
  }
  // Only active nearby rivals join the same kinematic contact layer as
  // city traffic. The rolling formation and finish results have no bodies.
  if (racing && distance < 100 ** 2) {
    center.copy(m.position);
    center.y += 0.65;
    if (!model.body)
      model.body = sim.box(half, center, m.quaternion, { mobile: true });
    else sim.move(model.body, center, m.quaternion, dt);
  } else if (model.body) {
    sim.remove(model.body);
    model.body = null;
  }
}
function traffic() {
  const occupied = [];
  if (!opponents.some((c) => !c.finish && c.s > length - 770)) return occupied;
  for (const a of residents) {
    if (a.type !== "traffic" || a.siren) continue;
    const { x, z } = a.m.position;
    if (Math.abs(x - east) > 10 || Math.abs(z) > 280) continue;
    occupied.push({
      s: length + gateZ - z,
      lane: x - east,
      target: x - east,
      speed: Math.cos(a.m.rotation.y) * a.cruise,
    });
  }
  return occupied;
}
let staged = false,
  boardTime = 0;
export function raceTick(result, dt, p, speed) {
  const done = result === "best" || result === "finish";
  if (!race.active && !race.armed && !staged && !done) return;
  if (race.armed || result === "start") {
    // All entries take the same rolling start, even for a slow cruiser or bike.
    if (!staged || opponents.some((c) => Math.abs(c.lane - p.x + east) < 2.4))
      stage(opponents, p, speed);
    for (const c of opponents) {
      c.s = gateZ - p.z;
      c.speed = speed;
    }
    player.s = gateZ - p.z;
    player.speed = speed;
    boardTime = 0;
    race.results = null;
  } else if (race.active || done) {
    trackPlayer(player, p, length / (gates.length - 1), race.progress, dt);
    advance(opponents, player, traffic(), dt, race.time);
  }
  if (race.active || done) {
    boardTime -= dt;
    if (boardTime <= 0 || done || result) {
      race.order = standings(opponents, player, race.time, done);
      race.position = race.order.indexOf("YOU") + 1;
      boardTime = 0.09;
    }
    if (done)
      race.results = {
        time: race.time,
        order: race.order.slice(),
        position: race.position,
        best: result === "best",
      };
  }
  for (const c of opponents) display(models[c.id], c, p, dt);
  staged = race.active || race.armed;
}
export function drawRivals(ctx) {
  if (!race.active) return;
  for (const c of opponents) {
    if (c.finish) continue;
    const p = models[c.id].m.position;
    ctx.fillStyle = c.paint;
    ctx.strokeStyle = "#071021";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(p.x, p.z, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
