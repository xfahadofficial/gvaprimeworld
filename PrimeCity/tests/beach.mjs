import { verifySurface } from "./surface.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
try {
  const p = await b.newPage({ viewport: { width: 1120, height: 630 } });
  const errors = [];
  p.on("pageerror", (e) => {
    if (!errors.length) console.log(e.stack.slice(0, 650));
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && errors.length < 3)
      console.log(m.text().slice(0, 850));
    if (m.type() === "error") errors.push(m.text());
  });
  p.setDefaultTimeout(45000);
  const key = (k) => p.keyboard.press(k),
    shot = (n) => p.screenshot({ path: "analysis/p4-" + n + ".png" });
  await p.goto(
    "http://127.0.0.1:5050/?play=sandbox&" + (process.argv[2] || "lite") + "&v=10",
  );
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
    undefined,
    { timeout: 100000 },
  );
  assert(
    await p.evaluate(() => !!window.ready),
    await p.locator("#message").innerText(),
  );
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
      ...(await import("/terrain/beach.js")),
      ...(await import("/city.js")),
    };
  });
  console.log("loaded", await p.evaluate(() => q.district));
  await shot("start");
  await key("F4");
  await p.waitForSelector("#atlas:visible");
  await shot("atlas");
  await key("F4");
  await key("l");
  await p.locator("#rides button", { hasText: "South Beach · Ocean Dr" }).click();
  await p.waitForFunction(() => q.state.near && q.hero.position.x > 2300);
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await shot("ocean");

  await p.keyboard.down("w");
  await p.waitForFunction(
    () =>
      q.car.position.z < -425 ||
      q.car.position.x < 2000 ||
      q.state.vehicleHealth < 90,
    undefined,
    { timeout: 62000 },
  );
  await p.keyboard.up("w");
  await shot("drive");
  const out = await p.evaluate(() => ({
    position: q.car.position.toArray(),
    speed: q.dash.speed,
    gl: q.renderer.getContext().getError(),
    people: q.actors.filter((a) => a.m.position.x > 800).length,
    health: q.state.vehicleHealth,
  }));
  console.log(out);
  assert(
    out.people > 3 &&
      out.speed > 45 &&
      out.position[0] > 2300 &&
      out.position[1] > 0.4 &&
      out.gl === 0 &&
      out.health > 95,
  );
  await p.evaluate(() => {
    q.stageWest({ x: 108, y: 0, z: -216, yaw: -Math.PI / 2 });
    q.state.yaw = -Math.PI / 2;
  });
  await p.keyboard.down("w");
  await p.waitForFunction(() => q.car.position.x > 220);
  await shot("bridge");
  await p.waitForFunction(
    () => q.car.position.x > 805 || q.car.position.z > 0,
    undefined,
    { timeout: 85000 },
  );
  const crossing = await p.evaluate(() => ({
    position: q.car.position.toArray(),
    speed: q.dash.speed,
    health: q.state.vehicleHealth,
  }));
  console.log("crossing", crossing);
  assert(
    crossing.position[0] > 805 &&
      crossing.position[1] > 0 &&
      crossing.health > 85,
  );
  await verifySurface(p);
  assert.equal(errors.length, 0);
} finally {
  await b.close();
}
