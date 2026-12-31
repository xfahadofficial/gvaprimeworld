import { emitter } from "./rendering/light.js";
import { T, V, camera, scene, renderer, damp } from "./core.js";
import { character } from "./rig.js";
import { assets } from "./config.js";
// The arms use the supplied character's original glove and jacket meshes.
// A short separate depth pass prevents the near weapon intersecting buildings.
const layer = new T.Scene(),
  eye = new T.PerspectiveCamera(62, 1, 0.025, 4);
eye.position.set(0, 1.59, 0.075);
const fill = new T.HemisphereLight(0xfff4ea, 0xa9b5dc, 1.7);
const burst = new T.PointLight(0xffaa4e, 0, 1.5);
layer.add(burst);
const flash = emitter(burst, 0xff972e, 0.17, 0.17);
const key = new T.DirectionalLight(0xffd7b6, 2.6);
key.position.set(1, 3, -1);
layer.add(key, fill);
let model,
  weapon,
  phase = 0,
  focus = 0,
  sway = 0;
let sleeves;
export async function setupView() {
  sleeves = await Promise.all([
    character(assets.player, false, true),
    character(assets.police, true, true),
  ]);
  useSleeves(0);
}
export function useSleeves(id) {
  if (model?.grip) model.removeFromParent();
  model = sleeves[id];
  if (model.grip) {
    layer.add(model);
    if (weapon) model.grip.add(weapon);
  }
}
export function viewWeapon(m) {
  if (weapon) weapon.removeFromParent();
  weapon = m.clone();
  weapon.traverse((n) => {
    n.castShadow = n.receiveShadow = false;
  });
  if (model?.grip) model.grip.add(weapon);
}
export function first(s) {
  return (
    s.distance === 3 &&
    !s.inside &&
    (!s.move || s.move === "Punch") &&
    !s.transitioning
  );
}
export function drawView(dt, s) {
  if (!first(s) || !model?.grip || !weapon || s.lookingBack) return;
  if (!weapon.parent) model.grip.add(weapon);
  layer.environment = scene.environment;
  layer.environmentIntensity = 0.65;
  focus = damp(focus, s.aim ? 1 : 0, 19, dt);
  phase += dt * (s.speed * 1.65 + 4);
  sway = damp(sway, Math.min(1, s.speed / 5), 10, dt);
  const wobble = sway * (1 - focus * 0.9);
  model.position.set(
    0.084 * (1 - focus) + 0.014 * Math.sin(phase) * wobble,
    0.031 * focus + 0.009 * Math.cos(2 * phase) * wobble - 0.054 * wobble,
    0,
  );
  eye.position.x = 0.018 + focus * 0.052;
  eye.fov = 64 - 12 * focus;
  eye.aspect = camera.aspect;
  eye.updateProjectionMatrix();
  weapon.visible = !s.unarmed;
  burst.position.set(0.12, 1.6, -0.79);
  burst.intensity = s.kick * 3.5;
  flash.visible = !s.unarmed && s.kick > 0.035;
  model.pose(
    dt,
    s.speed,
    !s.unarmed,
    s.kick,
    s.reload,
    false,
    false,
    false,
    0,
    {
      fps: true,
      move: s.punch ? "Punch" : "",
      progress: s.punch,
      guard: s.unarmed,
      hand: s.hand,
    },
  );
  if (s.unarmed && !s.punch && !s.aim) return;
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(layer, eye);
  renderer.autoClear = auto;
}

// Align the live HTML touchscreen to the right glove in the near camera.
// Render once per layout change while the phone pauses the simulation.
export function drawHandset(rect) {
  if (!model?.grip) return;
  eye.aspect = camera.aspect;
  eye.fov = 61;
  eye.position.x = 0;
  eye.updateProjectionMatrix();
  layer.environment = scene.environment;
  model.position.setScalar(0);
  model.pose(0.08, 0, true, 0, 0, false, false, false, 0, { fps: true });
  weapon.visible = false;
  flash.visible = false;
  burst.intensity = 0;
  const depth = 0.34,
    span = depth * Math.tan((eye.fov * Math.PI) / 360);
  const target = new V(
    ((2 * (rect.right - 10)) / innerWidth - 1) * span * eye.aspect,
    (1 - (2 * (rect.top + 0.73 * rect.height)) / innerHeight) * span,
    -depth,
  ).add(eye.position);
  model.position.copy(target.sub(model.grip.getWorldPosition(new V())));
  const clear = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(layer, eye);
  renderer.autoClear = clear;
}
