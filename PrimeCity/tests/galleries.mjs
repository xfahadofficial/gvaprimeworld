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
  console.log("Ready", await p.locator("#message").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
    };
  });

  const newCars = await p.evaluate(async () => {
    const { vehicle } = await import("/fleet.js");
    const out = [];
    for (const i of [23, 24, 25]) {
      const m = await vehicle(i);
      const size = new q.T.Box3().setFromObject(m, true).getSize(new q.V());
      out.push([
        m.name,
        m.userData.report,
        m.userData.fallback,
        size.toArray(),
      ]);
      q.release(m);
    }
    return out;
  });
  console.log(newCars);
  assert(newCars.every((c) => !c[2] && c[3][2] > 4));
  const state = () =>
    p.evaluate(() => ({
      phase: q.state.tower,
      xyz: q.hero.position.toArray(),
      angle: q.camera.rotation.y,
    }));
  const phase = async (name) =>
    p.waitForFunction((n) => q.state.tower === n, name, { timeout: 80000 });
  for (const [name, id, h] of [
    ["Dubai · Burj Khalifa", "dubai", 555],
    ["Paris · Eiffel Tower", "paris", 276],
    ["Tokyo · Tokyo Tower", "tokyo", 250],
  ]) {
    await key("l");
    await p.locator("#rides button", { hasText: name }).first().click();
    await p.locator("#skyVisit").waitFor({ timeout: 16000 });
    await wait(400);
    const before = await state();
    console.log(id, before);
    await shot("door-" + id);
    await p.keyboard.down("w");
    await phase("lobby");
    await p.keyboard.up("w");
    if (id === "dubai") await shot("lobby");
    await key("Enter");
    await phase("up");
    await wait(1000);
    const up = await state();
    assert(up.xyz[1] > 0 && up.xyz[1] < h);
    if (id === "dubai") await shot("lift");
    await phase("deck");
    await wait(450);
    const top = await state();
    assert.equal(top.xyz[1], h);
    await p.keyboard.down("w");
    await wait(1100);
    await p.keyboard.up("w");
    const moved = await state();
    assert(moved.xyz[2] < top.xyz[2] - 0.1);
    await shot("deck-" + id);
    await p.keyboard.down("ArrowRight");
    await wait(600);
    await p.keyboard.up("ArrowRight");
    assert((await state()).angle !== top.angle);
    await key("Enter");
    await phase("down");
    await phase("lobby");
    await key("Backspace");
    await phase(null);
    await wait(500);
    const after = await state();
    assert(Math.hypot(...before.xyz.map((v, i) => v - after.xyz[i])) < 2.6);
    console.log("PASS", id, h, after);
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
