import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const before = process.argv.includes("--baseline");
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
try {
  const p = await browser.newPage({ viewport: { width: 850, height: 478 } });
  p.setDefaultTimeout(105000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 170));
  });
  await p.goto("http://127.0.0.1:5050/?play=sandbox&lite&test=patrol");
  await p.waitForFunction(() => window.ready);
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/core.js")),
      ...(await import("/city.js")),
      ...(await import("/player.js")),
      ...(await import("/dispatch.js")),
    };
  });
  await p.keyboard.press("z");
  await p.waitForFunction(() => q.state.distance === 3);
  await p.evaluate(() => {
    q.pressed.add("Fire");
  });
  await p.waitForFunction(() => q.actors.some((a) => a.siren));
  const result = await p.evaluate(async () => {
    const car = q.actors.find((a) => a.siren),
      m = car.m,
      pos = m.position,
      start = pos.clone(),
      yaw = m.rotation.y,
      sp = pos.distanceTo(q.hero.position);
    let maxAngle = 0,
      maxSlip = 0,
      maxSpeed = 0,
      min = sp,
      prev = pos.clone(),
      head = yaw;
    q.state.yaw = Math.atan2(
      q.hero.position.x - pos.x,
      q.hero.position.z - pos.z,
    );
    const begin = performance.now();
    while (performance.now() - begin < 14000) {
      await new Promise((r) => requestAnimationFrame(r));
      const delta = pos.clone().sub(prev),
        turn = Math.acos(Math.cos(head - m.rotation.y));
      maxAngle = Math.max(maxAngle, turn);
      if (delta.length() > 0.03)
        maxSlip = Math.max(
          maxSlip,
          Math.acos(Math.cos(Math.atan2(-delta.x, -delta.z) - m.rotation.y)),
        );
      maxSpeed = Math.max(maxSpeed, car.cruise);
      min = Math.min(min, pos.distanceTo(q.hero.position));
      head = m.rotation.y;
      prev.copy(pos);
      if (min < 4.95) break;
    }
    return {
      sp,
      start: start.toArray(),
      yaw,
      final: pos.toArray(),
      min,
      maxSlip,
      maxAngle,
      maxSpeed,
      finalSpeed: car.cruise,
      stars: q.heat.stars,
      wheels: m.userData.wheelNames,
      gl: q.renderer.getContext().getError(),
    };
  });
  console.log(result, errors.slice(0, 3));
  await p.screenshot({
    path: "analysis/patrol-" + (before ? "before" : "after") + ".png",
  });
  if (!before) {
    assert.equal(errors.length, 0);
    assert.equal(result.gl, 0);
    assert(result.sp > 41 && result.min < 5 && result.min > 3.3);
    assert(result.finalSpeed < 4);
    assert(result.maxSlip < 0.2 && result.maxAngle < 0.25);
  }
} finally {
  await browser.close();
}
