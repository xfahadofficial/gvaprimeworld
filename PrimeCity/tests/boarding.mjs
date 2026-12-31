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
      "&hour=21",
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
    .filter({ hasText: /Tokyo.*Discovery/ })
    .first()
    .click();
  await wait(1100);
  const sample = () =>
    p.evaluate(() => ({
      x: q.hero.position.x,
      z: q.hero.position.z,
      speed: q.state.speed,
      near: q.state.nearRide?.name,
      stamina: q.state.stamina,
    }));
  const start = await sample();
  console.log("start", start);
  await p.keyboard.down("w");
  await p.waitForFunction(() => q.state.speed > 1.6);
  await wait(650);
  const walk = await sample();
  console.log("walk", walk);
  assert(walk.speed > 1.4 && walk.speed < 2.3);
  await p.keyboard.down("Shift");
  await p.waitForFunction(() => q.state.speed > 3.8);
  const run = await sample();
  console.log("run", run);
  await p.waitForFunction(
    ([x, z]) =>
      q.state.nearRide?.space &&
      Math.hypot(q.hero.position.x - x, q.hero.position.z - z) > 23 &&
      q.state.speed < 0.2,
    [start.x, start.z],
    { timeout: 85000 },
  );
  await wait(900);
  const stopped = await sample();
  console.log("stopped", stopped);
  await shot("tokyo-booster");
  assert(stopped.speed < 0.2);
  await key("Enter");
  await p.keyboard.up("w");
  await p.keyboard.up("Shift");
  await p.waitForFunction(() => q.state.ride?.space, null, { timeout: 7000 });
  await shot("tokyo-boarded");
  console.log("Boarded", await p.evaluate(() => q.state.ride.name));
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  clearTimeout(timer);
}
