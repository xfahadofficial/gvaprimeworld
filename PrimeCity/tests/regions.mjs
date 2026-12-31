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
  await key("F4");
  await wait(400);
  await shot("map");
  await key("F4");
  for (const dest of [
    "Dubai · Deira",
    "Paris · Bastille",
    "Tokyo · Ginza",
    "Tokyo · Shibuya",
  ]) {
    await key("l");
    await p
      .locator("#rides button", { hasText: dest })
      .click({ timeout: 12000 });
    await wait(2300);
    await p.keyboard.down("w");
    await wait(700);
    await p.keyboard.up("w");
    await shot(dest.split(" ")[2]);
    const pos = await p.evaluate(() => q.hero.position.toArray());
    console.log(dest, pos);
    assert(Math.abs(pos[1]) < 0.45 && pos[0] > 20000);
  }
  await key("l");
  await p.locator("#rides button", { hasText: "Tokyo · Ginza" }).click();
  await wait(1900);
  await key("Enter");
  await p.waitForFunction(() => q.state.inside, null, { timeout: 9000 });
  await wait(900);
  const start = await p.evaluate(() => q.car.position.toArray());
  await p.keyboard.down("w");
  await wait(1800);
  await p.keyboard.up("w");
  await shot("drive");
  console.log(
    "driving",
    await p.evaluate(() => [q.state.inside, q.car.position.toArray()]),
  );
  assert(
    await p.evaluate(
      (pos) => q.car.position.distanceTo(new q.V(...pos)) > 1,
      start,
    ),
  );
  assert(
    await p.evaluate(
      () => q.state.inside && !q.renderer.getContext().isContextLost(),
    ),
  );
  assert.equal(errors.length, 0, errors[0]);
} finally {
  await b.close();
}
