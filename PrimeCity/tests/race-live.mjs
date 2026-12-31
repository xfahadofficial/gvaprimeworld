import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  p.on("pageerror", (e) => {
    if (!errors.length) console.error(e.stack);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      if (!errors.length) console.log(m.text());
      errors.push(m.text());
    }
  });
  await p.goto("http://127.0.0.1:5050/?play=sandbox&lite&v=10");
  await p.waitForFunction(() => window.ready, undefined, { timeout: 100000 });
  await p.evaluate(
    async () =>
      (window.q = {
        ...(await import("/player.js")),
        ...(await import("/core.js")),
        ...(await import("/terrain/race.js")),
        ...(await import("/terrain/raceScene.js")),
        ...(await import("/drive.js")),
      }),
  );
  await p.keyboard.press("l");
  await p.locator("#rides button", { hasText: "Highway" }).click();
  await p.waitForFunction(() => q.state.near && q.car.position.z < -310);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => q.state.inside);
  await p.keyboard.down("w");
  await p.waitForFunction(() => q.raceState.active && q.raceState.time > 0.75);
  const snap = () =>
    p.evaluate(() => ({
      elapsed: q.raceState.time,
      position: q.raceState.position,
      order: q.raceState.order,
      health: q.state.vehicleHealth,
      gate: q.raceState.progress,
      speed: q.dash.speed,
      racers: q.opponents.map((c) => ({
        name: c.name,
        s: c.s,
        speed: c.speed,
        visible: q.scene.getObjectByName("Pacific 01 " + c.name).visible,
      })),
      gl: q.renderer.getContext().getError(),
    }));
  const launch = await snap();
  console.log("Rolling start", launch);
  assert.equal(launch.racers.length, 3);
  assert.equal(launch.order.length, 4);
  assert(launch.racers.every((c) => c.visible && c.s > 3 && c.speed > 0));
  await p.screenshot({ path: "analysis/race-rolling.png" });
  await p.waitForFunction(() => q.raceState.progress >= 1);
  const first = await snap();
  console.log("First gate", first);
  assert(first.racers.every((c, i) => c.s > launch.racers[i].s + 60));
  assert.equal(
    new Set(first.racers.map((c) => Math.round(c.speed * 10))).size,
    3,
  );
  assert.equal(first.gl, 0);
  assert(first.health > 98);
  await p.keyboard.up("w");
  await p.keyboard.press("t");
  await p.waitForFunction(() => !q.raceState.active);
  assert((await snap()).racers.every((c) => !c.visible));
  assert.deepEqual(errors, []);
  console.log(
    "PASS independent racers, standings, clean launch and cancellation",
  );
} finally {
  await b.close();
}
