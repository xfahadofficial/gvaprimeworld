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
const timer = setTimeout(() => b.close(), 275000);
p.on("crash", () => console.log("renderer crash"));
p.on("requestfailed", (r) => console.log(r.url().slice(0, 130), r.failure()));

p.on("pageerror", (e) => {
  if (!errors.length) console.log(e.stack);
  errors.push(e.message);
});
p.on("console", (m) => {
  if (m.type() === "warning" && m.text().includes("Error"))
    console.log(m.text().slice(0, 120));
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
      ...(await import("/drive.js")),
      ...(await import("/controls.js")),
    };
  });
  await key("l");
  await p
    .locator("#rides button")
    .filter({ hasText: /Dubai.*Discovery/ })
    .first()
    .click();
  await wait(1100);
  await shot("shuttle-pad");
  await key("Enter");
  await p.waitForFunction(() => q.state.ride?.space);
  await p.keyboard.down("Shift");
  await key("w");
  await p.waitForFunction(() => q.state.ride?.altKm > 8, null, {
    timeout: 20000,
  });
  assert(
    await p.evaluate(
      () => q.state.ride.motor.visible && q.state.ride.exhaustDensity === 10,
    ),
  );
  console.log("Booster ignition");
  await shot("shuttle-launch");
  await p.waitForFunction(
    () => q.state.ride.separated && q.state.ride.altKm > 80,
    null,
    { timeout: 50000 },
  );
  await shot("shuttle-separation");
  assert(
    await p.evaluate(
      () => q.state.ride.motor.visible && !q.state.ride.tankFree,
    ),
  );
  await p.waitForFunction(() => q.state.ride.altKm > 145, null, {
    timeout: 90000,
  });
  await shot("shuttle-ascent");
  await p.waitForFunction(
    () => q.state.ride.flight === "Escape" && q.state.ride.altKm > 425,
    null,
    { timeout: 110000 },
  );
  const stats = await p.evaluate(() => {
    const { altKm, kmps, escapeKmps } = q.state.ride;
    return { altKm, kmps, escapeKmps };
  });
  console.log(stats);
  assert(stats.kmps >= stats.escapeKmps);
  await shot("shuttle-space");
  await key("v");
  await wait(600);
  await shot("shuttle-wing");
  assert.equal(await p.evaluate(() => q.state.ride.view), 1);
  await key("v");
  await wait(750);
  await shot("shuttle-cockpit");
  assert(!(await p.locator("#place").isVisible()));
  assert(
    await p.evaluate(() => q.state.ride.view === 2 && q.state.ride.tankFree),
  );
  await key("s");
  await p.waitForFunction(() => q.state.ride.flight === "Ready", null, {
    timeout: 110000,
  });
  assert(
    await p.evaluate(() => !q.state.ride.separated && !q.state.ride.tankFree),
  );
  await p.keyboard.up("Shift");
  await key("Enter");
  await p.waitForFunction(() => !q.state.inside);
  assert.deepEqual(errors, []);
  console.log("Discovery landed and exited");
} finally {
  await b.close();
  clearTimeout(timer);
}
