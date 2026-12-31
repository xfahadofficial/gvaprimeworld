import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: [
    "--disable-extensions",
    "--js-flags=--optimize-for-size",
    "--disable-background-networking",
    "--enable-low-end-device-mode",
    "--enable-unsafe-swiftshader",
    "--renderer-process-limit=1",
  ],
});
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
p.on("pageerror", (e) => {
  if (!errors.length) console.log(e.stack);
  errors.push(e.message);
});
p.on("console", (m) => {
  if (m.type() === "error") {
    if (!errors.length) console.log(m.text().slice(0, 400));
    errors.push(m.text());
  }
});
p.on("response", (r) => {
  if (!r.ok() && r.status() !== 304) console.log(r.status(), r.url());
});
const key = (k) => p.keyboard.press(k),
  shot = (n) => p.screenshot({ path: "analysis/region-" + n + ".png" }),
  wait = (n) => p.waitForTimeout(n);
try {
  await p.goto(
    "http://127.0.0.1:5050/?play=sandbox&" +
      (process.argv[2] || "lite") +
      "&hour=16",
    { waitUntil: "domcontentloaded" },
  );
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
    null,
    { timeout: 115000 },
  );
  assert(await p.evaluate(() => window.ready));
  console.log("Ready", await p.locator("#message").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
    };
  });

  await p.evaluate(async () => {
    Object.assign(q, await import("/city.js"), await import("/mobility.js"));
    const yacht = q.rides.find((r) => r.name === "Dubai / Marina Yacht");
    q.visitRide(yacht);
  });
  await p.waitForFunction(
    () => q.state.nearRide?.name === "Dubai / Marina Yacht",
  );
  await key("Enter");
  await p.waitForFunction(() => q.state.ride?.kind === "boat");
  await p.keyboard.down("w");
  await wait(1200);
  await p.keyboard.up("w");
  await shot("marina");
  for (let i = 1; i <= 2; i++) {
    await key("v");
    await p.waitForFunction((n) => q.state.ride.view === n, i);
  }
  await wait(400);
  await shot("helm");
  const boat = await p.evaluate(() => [
    q.state.ride.name,
    q.state.ride.root.position.x,
    q.state.ride.speed,
  ]);
  console.log(boat);
  assert(boat[1] > 29000 && boat[2] > 0);
  await p.keyboard.down("Space");
  await p.waitForFunction(() => q.state.ride.speed < 2);
  await p.keyboard.up("Space");
  await key("Enter");
  await p.waitForFunction(() => !q.state.inside && !q.state.transitioning);
  await p.evaluate(() =>
    q.visitRide({
      gate: q.car.position.clone().add(new q.V(-1.35, -0.5, 0)),
      yaw: 0,
    }),
  );
  await wait(700);
  await key("Enter");
  await p.waitForFunction(() => q.state.inside && !q.state.ride);
  await p.evaluate(() =>
    q.stageWest({ x: 48430, z: -1581.3, yaw: -Math.PI / 2, y: 0 }),
  );
  await p.waitForFunction(
    () => q.actors.filter((a) => a.express && a.m.visible).length > 4,
  );
  await wait(1100);
  await shot("coast");
  const count = await p.evaluate(
    () => q.actors.filter((a) => a.express && a.m.visible).length,
  );
  console.log("Visible traffic", count);
  assert.equal(errors.length, 0);
} finally {
  await b.close();
}
