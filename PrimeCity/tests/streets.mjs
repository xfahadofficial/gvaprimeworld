import { metros } from "../terrain/hubs.js";
import { shops } from "../terrain/shops.js";
const mode = process.argv[3] || "after";

import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--disable-extensions","--js-flags=--optimize-for-size","--enable-low-end-device-mode","--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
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
  await p.waitForFunction(()=>/^\d\d:\d\d:\d\d$/.test(document.getElementById('localTime').textContent))
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await wait(900);
  for (const city of metros) {
    const shop = shops[city.id][0],
      yaw = shop.yaw,
      x = city.x + shop.x,
      z = city.z + shop.z;
    await p.evaluate(
      ({ x, z, yaw }) =>
        q.stageWest({
          x: x + 18 * Math.sin(yaw) + 3.1 * Math.cos(yaw),
          z: z + 18 * Math.cos(yaw) - 3.1 * Math.sin(yaw),
          yaw,
          y: 0,
        }),
      { x, z, yaw },
    );
    await p.evaluate(city=>{
       const w=document.getElementById('weatherMode')
       w.value=city==='paris'?'rain':city==='tokyo'?'mist':'clear'
       w.dispatchEvent(new Event('change'))
    },city.id)
    await wait(1400);
    console.log('Fog',await p.evaluate(()=>q.scene.fog.density))
    await shot(city.id + "-" + mode);
    await p.keyboard.down("w");
    const r = await p.evaluate(
      async ({ x, z, yaw }) => {
        const ms = [];
        let prev,
          near = 100,
          peak = 0;
        for (let i = 0; i < 125; i++) {
          const t = await new Promise(requestAnimationFrame);
          if (prev) ms.push(t - prev);
          prev = t;
          const pos = q.car.position;
          near = Math.min(
            near,
            (pos.x - x) * Math.sin(yaw) + (pos.z - z) * Math.cos(yaw),
          );
          peak = Math.max(peak, q.dash.speed);
          if (near < 2.7 && ms.length >= 65) break;
        }
        ms.sort((a, b) => a - b);
        return {
          median: ms[Math.floor(ms.length * 0.5)],
          p95: ms[Math.floor(ms.length * 0.95)],
          peak,
          near,
          draws: q.renderer.info.render.calls,
          tris: q.renderer.info.render.triangles,
        };
      },
      { x, z, yaw },
    );
    await p.keyboard.up("w");
    console.log(city.id, JSON.stringify(r));
    await shot(city.id + "-impact-" + mode);
    if (r.near < 0.65 || r.near > 3 || r.peak < 5)
      errors.push("collision " + city.id);
  }
  assert.equal(errors.length, 0, errors[0]);
} finally {
  await b.close();
}
