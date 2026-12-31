import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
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
    "http://127.0.0.1:5050/?play=sandbox&" + (process.argv[2] || "lite") + "&hour=16",
    { waitUntil: "domcontentloaded" },
  );
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
    null,
    { timeout: 115000 },
  );
  console.log("Ready", await p.locator("#message").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
    };
  });
  const rooms = await p.evaluate(
    async () => (await import("/terrain/venues.js")).venues,
  );
  for (const v of rooms) {
    await key("l");
    await p
      .locator("#rides button", { hasText: v.name + " · " + v.label })
      .click({ timeout: 10000 });
    await wait(600);
    await p.evaluate(({ x, z, yaw }) => {
      window.depth = () =>
        (q.hero.position.x - x) * Math.sin(yaw) +
        (q.hero.position.z - z) * Math.cos(yaw);
    }, v);
    await p.keyboard.down("w");
    try {
      await p.waitForFunction(() => depth() < -3.8, null, { timeout: 5400 });
    } catch {
      errors.push(v.label + " blocked");
    }
    await p.keyboard.up("w");
    await wait(250);
    const d = await p.evaluate(() => [depth(), q.hero.position.y]);
    console.log(v.label, d);
    if (v.index === 0 || d[0] > 0) await shot(v.id + "-inside" + v.index);
    if (d[0] > -0.8 || d[0] < -6.6 || Math.abs(d[1]) > 0.3)
      errors.push(v.label + " bounds");
    await p.keyboard.down("s");
    try {
      await p.waitForFunction(() => depth() > 1.1, null, { timeout: 4000 });
    } catch {
      errors.push(v.label + " exit");
    }
    await p.keyboard.up("s");
    await wait(170);
  }
  console.log("issues", errors.slice(0, 16));
  assert.equal(errors.length, 0, errors[0]);
} finally {
  await b.close();
}
