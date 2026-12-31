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
  const snap = () =>
    p.evaluate(() => ({
      pos: q.hero.position.toArray(),
      speed: q.state.speed,
      yaw: q.state.yaw,
      swim: q.state.swimming,
      air: q.state.airborne,
      near: q.state.near,
    }));
  for (const dest of [
    "Tokyo · Tokyo Tower",
    "Paris · Eiffel Tower",
    "Dubai · Downtown",
    "Paris · Bastille",
    "Tokyo · Ginza",
    "Tokyo · Shibuya",
    "Dubai · Deira",
    "Paris · Champ de Mars",
  ]) {
    await key("l");
    await p.locator("#rides button", { hasText: dest }).first().click();
    await wait(750);
    const start = await snap();
    await p.keyboard.down("w");
    await wait(1400);
    const end = await snap();
    await p.keyboard.up("w");
    await wait(500);
    const idle = await snap();
    console.log(dest, JSON.stringify({ start, end, idle }));
    await shot("arrival-" + dest.split(" ")[2]);
    if (dest.includes("Tower")) {
      const name = dest.includes("Tokyo") ? "Tokyo Tower" : "Eiffel Tower";
      const data = await p.evaluate((name) => {
        const { T, scene, renderer } = q;
        const tower = scene.getObjectByName(name);
        const bounds = new T.Box3().setFromObject(tower, true);
        const camera = new T.PerspectiveCamera(
          56,
          innerWidth / innerHeight,
          1,
          1400,
        );
        camera.position.copy(tower.position).add(new T.Vector3(138, 89, 360));
        camera.lookAt(tower.position.clone().add(new T.Vector3(0, 150, 0)));
        renderer.render(scene, camera);
        return { height: bounds.max.y, image: renderer.domElement.toDataURL() };
      }, name);
      assert.equal(data.height, name === "Tokyo Tower" ? 333 : 330);
      (await import("node:fs")).writeFileSync(
        "analysis/" + name + ".png",
        Buffer.from(data.image.split(",")[1], "base64"),
      );
    }
    if (
      end.speed < 1.4 ||
      idle.speed > 0.15 ||
      Math.abs(idle.pos[1]) > 0.05 ||
      idle.swim ||
      Math.hypot(end.pos[0] - start.pos[0], end.pos[2] - start.pos[2]) < 0.5
    )
      errors.push(dest);
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
