import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
p.setDefaultTimeout(100000);
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message.slice(0, 240));
});
p.on("console", (m) => {
  if (m.type() === "error") {
    console.log(m.text().slice(-400));
    errors.push(m.text());
  }
});
try {
  await p.goto("http://127.0.0.1:5050/?play=sandbox&lite&v=6");
  await p.waitForFunction(() => window.ready);
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/core.js")),
      ...(await import("/player.js")),
      ...(await import("/city.js")),
      ...(await import("/dispatch.js")),
      ...(await import("/story.js")),
      ...(await import("/surveillance.js")),
    };
    window.wall = q.solid(
      q.hero.position.x,
      1.6,
      q.hero.position.z + 1.5,
      6,
      3,
      0.2,
    );
  });
  await p.waitForFunction(() => q.camera.position.z - q.hero.position.z < 1.45);
  assert(await p.evaluate(() => q.camera.position.z - q.hero.position.z > 0.1));
  console.log("PASS · camera stays in front of wall");
  await p.evaluate(() => q.world.removeCollider(wall, true));
  await p.keyboard.press("z");
  await p.waitForFunction(() => q.state.distance === 3);
  await p.evaluate(() => {
    q.keys.aim = true;
    const dir = q.camera.getWorldDirection(new q.V());
    const point = q.camera.position.clone().addScaledVector(dir, 4);
    const collider = q.world.createCollider(
      q.R.ColliderDesc.ball(0.13).setTranslation(point.x, point.y, point.z),
    );
    window.target = collider;
  });
  await p.waitForFunction(() => q.camera.fov < 53);
  await p.evaluate(() => q.pressed.add("Fire"));
  await p.waitForFunction(() => q.state.ammo === 29);
  assert(await p.evaluate(() => q.state.lastHit === target.handle));
  assert(await p.evaluate(() => !!q.heat.stars && !!q.state.camera));
  console.log("PASS · ADS ray hits 13 cm collider at 4 m and triggers CCTV");
  await p.screenshot({ path: "analysis/ads-check.png" });
  assert.equal(errors.length, 0);
} finally {
  await b.close();
}
