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
  const check = (fn) => p.waitForFunction(fn, null, { timeout: 100000 });
  await key("j");
  await key("j");
  await key("j");
  await key("o");
  await check(() => q.state.ride.flight === "Orbit");
  console.log("Orbit", await p.evaluate(() => q.state.ride.period));
  await key("u");
  await wait(900);
  await shot("orbit");
  await key("s");
  await check(() => q.state.ride.heat > 0.7);
  await shot("heat");
  await check(() => q.state.ride.glide);
  await wait(1200);
  await shot("final");
  await p.keyboard.down("ArrowUp");
  await check(() => q.state.ride.manual);
  await p.keyboard.up("ArrowUp");
  console.log("Manual OK");
  await key("o");
  await check(() => !q.state.ride.manual);
  await check(() => q.state.ride.alt < 70);
  await shot("runway");
  await check(() => q.state.ride.flight === "Landed");
  console.log("landed", await p.evaluate(() => q.state.ride.runway));
  await shot("landed");
  await key("Enter");
  await check(() => !q.state.inside);
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  clearTimeout(timer);
}
