import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
const p = await browser.newPage({ viewport: { width: 1152, height: 648 } });
p.setDefaultTimeout(100000);
const watchdog = setTimeout(() => browser.close(), 130000);
watchdog.unref();
const errors = [],
  start = Date.now();
p.on("pageerror", (e) => {
  console.log(e.stack?.slice(0, 420));
  errors.push(e.message);
});
p.on("console", (m) => {
  if (m.type() === "error") {
    console.log(m.text().slice(0, 500));
    errors.push(m.text());
  }
});
const key = (k) => p.keyboard.press(k),
  shot = (name) => p.screenshot({ path: "analysis/p6-" + name + ".png" });
try {
  await p.goto("http://127.0.0.1:5050/?play=sandbox&high&hour=17", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForTimeout(1900);
  await shot("startup");
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
  );
  console.log("load", Date.now() - start);
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
      ...(await import("/player.js")),
      ...(await import("/quality.js")),
    };
  });
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await p.keyboard.down("w");
  console.log(
    await p.evaluate(async () => {
      const ms = [],
        calls = [],
        tris = [];
      let prev;
      for (let i = 0; i < 40; i++) {
        const t = await new Promise(requestAnimationFrame);
        if (i > 6) {
          ms.push(t - prev);
          calls.push(q.renderer.info.render.calls);
          tris.push(q.renderer.info.render.triangles);
        }
        prev = t;
      }
      const avg = (a) => Math.round(a.reduce((a, b) => a + b) / a.length);
      ms.sort((a, b) => a - b);
      return {
        median: ms[16],
        p95: ms[31],
        calls: avg(calls),
        tris: avg(tris),
        level: q.quality.level,
        speed: q.dash.speed,
        position: q.car.position.toArray(),
      };
    }),
  );
  await p.keyboard.up("w");
  assert(await p.evaluate(() => !q.renderer.getContext().isContextLost()));
  await shot("drive");
  await p.keyboard.down("Shift");
  await p.keyboard.down("w");
  await p.waitForTimeout(850);
  await shot("boost");
  await p.keyboard.up("Shift");
  await p.keyboard.up("w");
  for (let i = 0; i < 3; i++) {
    await key("v");
    await p.waitForTimeout(140);
  }
  await p.keyboard.down("a");
  await p.waitForTimeout(280);
  await shot("high-cockpit");
  await p.keyboard.up("a");
  console.log(
    "cockpit",
    await p.evaluate(() => [
      q.state.view,
      document.body.classList.contains("inCab"),
      q.renderer.getContext().isContextLost(),
    ]),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
