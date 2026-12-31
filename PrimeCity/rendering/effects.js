import { Vector3 as V } from "three";
// Local MIT Effekseer WebGL runtime. Share Three's depth buffer and skip
// both WebGL state changes and WASM calls when the particle pool is idle.
export const fxStats = { ready: false, active: 0, played: 0, draws: 0 };
let context,
  burst,
  since = 0,
  ammo,
  cannon = false,
  gear = 1;
const pool = [],
  point = new V(),
  projection = new Float32Array(16),
  view = new Float32Array(16);
export async function loadEffects(renderer) {
  try {
    const lib = window.effekseer;
    await new Promise((ok, fail) =>
      lib.initRuntime("/vfx/effekseer.wasm", ok, fail),
    );
    context = lib.createContext();
    context.init(renderer.getContext(), {
      instanceMaxCount: 640,
      squareMaxCount: 1024,
    });
    context.setRestorationOfStatesFlag(false);
    await new Promise((ok, fail) => {
      burst = context.loadEffect("/vfx/Blow1.efkefc", 1, ok, fail);
    });
    renderer.resetState();
    fxStats.ready = true;
  } catch (e) {
    console.warn("Effekseer unavailable. Retaining native particle batch.", e);
  }
}
// Keep a short ignition flash distinct from longer-lived smoke and spray.
// Individual handles have real-time lifetimes even when presentation dips.
export function fireFX(p, scale, color, speed = 1, life = 0.45) {
  if (!fxStats.ready || pool.length >= 6) return;
  const h = context.play(burst, p.x, p.y, p.z);
  if (!h) return;
  h.setScale(scale, scale, scale);
  h.setAllColor(...color);
  h.setSpeed(speed);
  pool.push({ h, life });
  fxStats.played++;
}
export function cueEffects(dt, state, car, d, keys, camera) {
  const ride = state.ride,
    root = ride?.root ?? car;
  const at = (x, y, z) =>
    point.set(x, y, z).applyQuaternion(root.quaternion).add(root.position);
  const firing = ride?.kind === "tank" && ride.cool > 1.04;
  if (firing && !cannon)
    fireFX(
      ride.burst.getWorldPosition(point),
      0.34,
      [255, 181, 78, 255],
      2.8,
      0.23,
    );
  cannon = firing;
  if (
    !state.inside &&
    ammo !== undefined &&
    state.ammo < ammo &&
    state.kick > 0
  ) {
    const p = camera
      .getWorldDirection(point)
      .multiplyScalar(state.distance === 3 ? 1.7 : 4.35)
      .add(camera.position);
    fireFX(p, 0.039, [255, 196, 96, 230], 4, 0.095);
  }
  ammo = state.ammo;
  since = Math.max(0, since - dt);
  if (state.inside && !ride && d.speed > 26 && since <= 0) {
    const boost = (keys.ShiftLeft || keys.ShiftRight) && keys.KeyW;
    if (boost || gear < d.gear) {
      fireFX(
        at(0.46, -0.21, 2.36),
        boost ? 0.094 : 0.072,
        boost ? [75, 164, 255, 213] : [255, 132, 42, 235],
        3.6,
        0.15,
      );
      since = 0.17;
    } else if (d.hand > 0.45 && d.slip > 0.13) {
      fireFX(
        at(d.steer > 0 ? 0.83 : -0.83, -0.45, 1.75),
        0.088,
        [255, 157, 54, 158],
        2.25,
        0.2,
      );
      since = 0.21;
    }
  }
  gear = d.gear;
  for (let i = pool.length - 1; i >= 0; i--) {
    const item = pool[i];
    item.life -= dt;
    if (item.life <= 0 || !item.h.exists) {
      item.h.stop();
      pool.splice(i, 1);
    }
  }
  if (pool.length || fxStats.active)
    context.update(Math.min(3, Math.max(0.01, dt * 60)));
  fxStats.active = pool.length;
}
export function drawEffects(renderer, camera) {
  if (!pool.length) return;
  context.setProjectionMatrix(camera.projectionMatrix.toArray(projection));
  context.setCameraMatrix(camera.matrixWorldInverse.toArray(view));
  context.draw();
  fxStats.draws++;
  renderer.resetState();
}
