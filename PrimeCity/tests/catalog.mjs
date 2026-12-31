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
const timer = setTimeout(() => b.close(), 185000);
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
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await wait(900);
  for (const mode of [2, 0, 1]) {
    await key("h");
    await wait(650);
    assert.equal(await p.evaluate(() => q.dash.beam), mode);
    await shot("beam" + mode);
    console.log("Beam", mode);
  }
  await p.evaluate(() => {
    q.input.orbit = Math.PI;
    q.input.lastLook = performance.now();
  });
  await wait(400);
  await shot("front");
  await key("Enter");
  await p.waitForFunction(() => !q.state.inside);
  await wait(1200);
  const ready = async (n) => {
    await p
      .locator('#catalogView[data-ready="yes"]')
      .waitFor({ timeout: 18000 });
    await shot(n);
    console.log(n, await p.locator("#previewName").textContent());
  };
  await key("g");
  await ready("garage");
  assert(!(await p.locator("#rides").isVisible()));
  await p.locator("#cast button").first().focus();
  await ready("person");
  await key("l");
  await ready("shuttle");
  assert(!(await p.locator("#list").isVisible()));
  const choose = async (text, n) => {
    await p.locator("#rides button").filter({ hasText: text }).first().focus();
    await ready(n);
  };
  await choose("Burj Khalifa", "burj");
  await choose("Champ de Mars", "city");
  await p.setViewportSize({ width: 390, height: 780 });
  await wait(300);
  await shot("phoneplaces");
  await p.setViewportSize({ width: 960, height: 540 });
  await choose("Burj Khalifa", "tower");
  await p.locator("#confirmItem").click();
  await wait(2000);
  await shot("downtown");
  await key("l");
  await choose(/Dubai.*Discovery/i, "orbiter");
  await p.locator("#confirmItem").click();
  await wait(1700);
  await shot("boarding");
  await key("Enter");
  await wait(1500);
  await shot("discovery");
  console.log(
    await p.evaluate(async () => {
      const { state } = await import("/player.js");
      return state.ride?.name;
    }),
  );
  assert(await p.evaluate(() => q.state.ride?.space));
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  clearTimeout(timer);
}
