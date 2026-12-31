import { T, V, scene, world, R, pressed } from "./core.js";
import { arc, range, cameras, inCone } from "./story.js";
import { heat } from "./dispatch.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const eye = new V(),
  dir = new V();
// Real CCTV props share two draws. Detection uses a cone and a physics ray,
// never a second scene render or a readback from the GPU.
const parts = [],
  lights = new T.InstancedMesh(
    new T.BoxGeometry(0.14, 0.1, 0.1),
    new T.MeshBasicMaterial({ toneMapped: false }),
    cameras.length,
  );
const obj = new T.Object3D(),
  ink = new T.Color();
for (const c of cameras) {
  const yaw = -c.angle;
  for (const [w, h, d, x, y, z, color] of [
    [0.13, 3.8, 0.13, 0, 1.9, 0, 0x323445],
    [0.68, 0.1, 0.12, 0.3, 3.65, 0, 0x343344],
    [0.79, 0.36, 0.41, 0.65, 3.88, 0, 0xc8cad2],
    [0.13, 0.26, 0.32, 1.09, 3.88, 0, 0x151a2b],
    [0.36, 0.54, 0.35, 0.04, 1.3, 0, 0x425568],
  ]) {
    const geo = new T.BoxGeometry(w, h, d)
      .translate(x, y, z)
      .rotateY(yaw)
      .translate(c.x, 0, c.z);
    ink.setHex(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) ink.toArray(colors, i);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(geo);
  }
  obj.position.set(
    c.x + 0.78 * Math.cos(c.angle),
    3.65,
    c.z + 0.78 * Math.sin(c.angle),
  );
  obj.updateMatrix();
  lights.setMatrixAt(c.id, obj.matrix);
  lights.setColorAt(c.id, ink.setHex(0x39ffbc));
}
scene.add(
  new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true }),
  ),
  lights,
);
export function watching(p) {
  for (const c of cameras) {
    if (!inCone(c, p)) continue;
    eye.set(c.x, 3.87, c.z);
    dir.set(p.x, 1.22, p.z).sub(eye);
    const d = dir.length();
    if (
      !world.castRay(
        new R.Ray(eye, dir.normalize()),
        d,
        true,
        R.QueryFilterFlags.ONLY_FIXED,
      )
    )
      return c;
  }
}
let sample = 0;
export function monitor(dt, p, s, notify) {
  s.disabled = undefined;
  for (const c of cameras) c.offline = Math.max(0, c.offline - dt);
  sample -= dt;
  if (sample > 0 && !pressed.has("KeyI")) return;
  sample = 0.125;
  s.terminal =
    !s.inside && cameras.find((c) => Math.hypot(c.x - p.x, c.z - p.z) < 2.8);
  if (s.terminal && pressed.has("KeyI") && !s.transitioning) {
    s.terminal.offline = 45;
    s.disabled = s.terminal.id;
    notify("Camera " + (s.disabled + 1) + " offline · 45 s");
  }
  s.camera = watching(p);
  if (s.camera && heat.delay) heat.report(p, heat.severity, true);
  for (const c of cameras)
    lights.setColorAt(
      c.id,
      ink.setHex(c.offline ? 0x313444 : s.camera === c ? 0xff3044 : 0x44ffe2),
    );
  lights.instanceColor.needsUpdate = true;
}
export function cameraMap(ctx, p, s) {
  ctx.save();
  for (const c of cameras) {
    if (Math.hypot(p.x - c.x, p.z - c.z) > 148) continue;
    if (!c.offline) {
      ctx.fillStyle = s.camera === c ? "#ff755d90" : "#ffc77249";
      ctx.beginPath();
      ctx.moveTo(c.x, c.z);
      ctx.arc(c.x, c.z, range, c.angle - arc, c.angle + arc);
      ctx.fill();
    }
    ctx.fillStyle = c.offline ? "#333747" : "#ffd694";
    ctx.fillRect(c.x - 3, c.z - 3, 6, 6);
  }
  ctx.restore();
}
