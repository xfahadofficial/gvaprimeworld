// Test actual Jolt guidance and key commands without a browser renderer.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as T from "three";
import { simulation } from "../physics/jolt.js";
const coreURL = new URL("../core.js", import.meta.url).href;
const hooks = registerHooks({
  load(url, context, next) {
    if (url !== coreURL) return next(url, context);
    return {
      format: "module",
      shortCircuit: true,
      source: `import * as T from 'three'
   export {T}
   export const V=T.Vector3,camera={},clamp=T.MathUtils.clamp,keys={},pressed=new Set()`,
    };
  },
});
const { buildShuttle, rocketDynamics, guideRocket, deck } =
  await import("../orbit.js");
const { keys, pressed } = await import("../core.js");
hooks.deregister();
const sim = simulation();
const dt = 1 / 60;
function test(boost, x, shuttle = false) {
  const r = {
    kind: "rocket",
    root: new T.Group(),
    motor: new T.Group(),
    body: { setTranslation() {}, setNextKinematicTranslation() {} },
    home: new T.Vector3(x, 0.055, 320),
    gate: new T.Vector3(x + 5.9, 0.08, 320),
    flight: "Ready",
    view: 0,
  };
  if (shuttle) {
    buildShuttle(
      (kind, name, parts) => {
        assert.equal(kind, "rocket");
        Object.assign(r, parts);
        r.root.add(parts.g);
        return r;
      },
      new T.Group(),
      x,
      320,
      "Dubai",
    );
    assert.equal(r.exhaustDensity, 10);
    assert.equal(r.motor.children.length, 15);
  }
  r.root.position.copy(r.home);
  sim.box(new T.Vector3(24, 1, 24), new T.Vector3(x, -1, 320));
  sim.box(new T.Vector3(12, 0.65, 18), new T.Vector3(x + 16, deck - 0.65, 320));
  r.dynamics = rocketDynamics(sim, r);
  keys.ShiftLeft = boost;
  function tick(code) {
    if (code) pressed.add(code);
    const exit = guideRocket(r, dt, () => {});
    pressed.clear();
    sim.step(dt);
    r.dynamics.sync();
    assert(
      r.glide ||
        (r.space && r.airport != null && r.altKm < 161 && r.v < 0) ||
        (Math.abs(r.root.position.x - x) < 0.001 &&
          Math.abs(r.root.position.z - 320) < 0.001),
    );
    assert(Number.isFinite(r.kmps + r.altKm + r.escapeRatio));
    assert(r.altKm >= 0);
    return exit;
  }
  function until(state) {
    for (let n = 0; n < 4500; n++) {
      tick();
      if (r.flight === state) return;
    }
    assert.fail(
      "Never reached " +
        state +
        " from " +
        r.flight +
        " " +
        r.altKm +
        " " +
        r.kmps,
    );
  }
  assert(Math.abs(r.escapeKmps - 11.186) < 0.01);
  tick("KeyW");
  assert(r.motor.visible);
  assert(!tick("Enter"));
  if (shuttle) {
    for (let i = 0; i < 1800 && r.altKm < 55; i++) tick();
    assert(r.separated && !r.tankFree);
    assert.equal(r.motor.children.filter((m) => m.visible).length, 9);
  }
  until("Escape");
  if (shuttle) assert(r.tankFree);
  assert(r.kmps >= r.escapeKmps && r.kmps > 11);
  const h = r.altKm;
  for (let n = 0; n < 1500; n++) tick();
  assert(r.altKm > h + 1100 && r.root.position.y > deck);
  assert(r.kmps >= r.escapeKmps && r.kmps < 11.2);
  assert.equal(r.flight, "Escape");
  console.log(
    boost ? "Boost" : "Normal",
    "escape at",
    h,
    "km, coasting at",
    r.kmps,
    "km/s",
  );
  tick("Space");
  if (shuttle) {
    assert.equal(r.flight, "Escape");
    assert.equal(r.motor.visible, false);
    tick("KeyS");
    until("Ready");
    assert.equal(r.altKm, 0);
    assert(!r.separated && !r.tankFree);
    assert(r.motor.children.every((m) => m.visible));
    assert(tick("Enter"));
    for (let index = 0; index < 5; index++) {
      tick("KeyJ");
      tick("KeyO");
      until("Orbit");
      assert(r.kmps > 7.6 && r.kmps < 7.8);
      assert(r.period > 5500 && r.period < 5600);
      tick("KeyS");
      until("Re-entry");
      assert(r.heat > 0 && r.nose < -1);
      until("Final");
      until("Landed");
      assert(Math.abs(r.root.position.x - r.runway.x) < 20);
      assert.equal(r.alt, 0);
      console.log("Landed", r.runway.city, r.root.position.z - r.runway.z);
      tick("KeyT");
    }
    r.dynamics.craft.destroy();
    return;
  }
  until("Docked");
  assert.equal(r.root.position.y, deck);
  assert(Math.abs(r.altKm - 400) < 0.01);
  assert(tick("Enter").y > deck);
  tick("KeyS");
  until("Ready");
  assert.equal(r.altKm, 0);
  tick("Space");
  until("Docked");
  tick("ArrowUp");
  until("Escape");
  tick("ArrowDown");
  until("Ready");
  assert.equal(r.speed, 0);
  r.dynamics.craft.destroy();
}
test(false, 322);
test(true, 82730);
test(true, 30370, true);
test(false, 59370, true);
sim.dispose();
console.log(
  "PASS straight launch, positive escape energy, manual docking, station departure, landing",
);
