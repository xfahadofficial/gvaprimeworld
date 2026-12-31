import { verifySurface } from "./surface.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
try {
  const p = await b.newPage({ viewport: { width: 880, height: 495 } });
  const errors = [];
  p.on("pageerror", (e) => {
    if (!errors.length) console.log(e.message);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.text().includes("GL_OUT_OF_MEMORY"))
      console.log(m.text().slice(0, 200));
    if (m.type() === "error") {
      console.log(m.text().slice(0, 700));
      errors.push(m.text());
    }
  });
  p.setDefaultTimeout(100000);
  await p.goto(
    "http://127.0.0.1:5050/?play=sandbox&" + (process.argv[2] || "lite") + "&v=10",
  );
  await p.waitForFunction(() => window.ready);
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
    };
  });
  if (process.argv[2] === "high") {
    await p.screenshot({ path: "analysis/p4-high.png" });
  }
  await p.keyboard.press("l");
  await p.locator("#rides button", { hasText: "Marina" }).click();
  await p.waitForFunction(() => q.state.nearRide?.kind === "boat");
  await p.keyboard.down("d");
  await p.waitForFunction(() => q.hero.position.x > 123.2);
  await p.keyboard.press("Space");
  await p.waitForFunction(
    () => q.hero.position.x > 128 && q.hero.position.x < 131.3,
  );
  const dock = await p.evaluate(() => q.hero.position.toArray());
  console.log("Pier support", dock);
  assert(dock[1] > 0.08 && dock[1] < 0.29);
  await p.waitForFunction(() => q.state.swimming);
  const sample = await p.evaluate(async () => {
    const arr = [];
    for (let i = 0; i < 70; i++) {
      await new Promise(requestAnimationFrame);
      if (i % 10 === 0)
        arr.push(q.hero.position.toArray().map((a) => +a.toFixed(2)));
    }
    return arr;
  });
  await p.keyboard.up("d");
  console.log("bay", sample);
  await p.screenshot({
    path: "analysis/bay-" + (process.argv[2] || "after") + ".png",
  });
  assert(
    sample.every((p) => p[1] > -2.2),
    "Fell below water",
  );
  assert(await p.evaluate(() => q.state.swimming));
  await p.keyboard.down("a");
  await p.waitForFunction(() => q.hero.position.x < 132.1);
  await p.keyboard.press("Space");
  await p.waitForFunction(
    () => q.hero.position.x < 130.4 && q.hero.position.y >= 0,
  );
  await p.keyboard.up("a");
  console.log("Climb out passed");
  if (process.argv[2] === "high") await verifySurface(p);
  assert.equal(errors.length, 0);
} finally {
  await b.close();
}
