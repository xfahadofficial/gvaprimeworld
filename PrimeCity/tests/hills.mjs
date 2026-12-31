import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-unsafe-swiftshader",
    "--disable-gpu-shader-disk-cache",
    "--renderer-process-limit=1",
  ],
});
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.setDefaultTimeout(65000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (
      m.type() === "error" ||
      /Car fallback|Texture unavailable|CONTEXT_LOST/.test(m.text())
    )
      errors.push(m.text().slice(0, 140));
  });
  await p.goto("http://127.0.0.1:5050/?play=sandbox&lite&v=8");
  await p.waitForFunction(() => window.ready);
  await p.evaluate(
    async () =>
      (window.q = {
        ...(await import("/core.js")),
        ...(await import("/drive.js")),
        ...(await import("/player.js")),
      }),
  );
  await p.keyboard.press("l");
  await p.locator("#rides button", { hasText: "Sierra West" }).click();
  await p.waitForFunction(() => q.state.near);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => q.state.inside);
  await p.keyboard.down("w");
  await p.waitForFunction(() => q.car.position.x < -393);
  await p.keyboard.up("w");
  const result = await p.evaluate(() => ({
    position: q.car.position.toArray(),
    kmh: q.dash.speed,
    loaded: [...q.loaded],
    gpu: !q.renderer.getContext().isContextLost(),
  }));
  console.log(result);
  assert(result.position[1] > 2 && result.kmh > 30 && result.gpu);
  await p.screenshot({ path: "analysis/sierra.png" });
  await p.keyboard.press("t");
  await p.waitForFunction(() => q.car.position.z > 55);
  assert.deepEqual(errors.slice(0, 3), []);
} finally {
  await b.close();
}
