import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 856, height: 482 } });
  p.setDefaultTimeout(45000);
  p.on("pageerror", (e) => {
    if (!errors.length) console.error(e);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      if (!errors.length) console.error(m.text().slice(-600));
      errors.push(m.text());
    }
  });
  await p.goto("http://127.0.0.1:5050/?play=sandbox&lite&v=10");
  await p.waitForFunction(
    () =>
      window.ready ||
      document.querySelector("#message").textContent.includes("failed"),
    undefined,
    { timeout: 120000 },
  );
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
    };
  });
  for (const [id, sign, z] of [
    ["cafe", -1, 27],
    ["lounge", 1, 81],
    ["market", 1, -27],
  ]) {
    // Place the player on the sidewalk, then walk through the door using inputs.
    const checks = await p.evaluate(
      ({ sign, z }) => {
        const { V, R, world, state, visitRide } = q;
        visitRide({
          gate: new V(sign * 12.57 + 0.6, 0.15, z),
          yaw: (-sign * Math.PI) / 2,
        });
        state.distance = 3;
        function scan(off) {
          return world.castRay(
            new R.Ray(new V(sign * 12.57, 1, z + off), new V(sign, 0, 0)),
            18,
            true,
            R.QueryFilterFlags.ONLY_FIXED,
          )?.timeOfImpact;
        }
        return { door: scan(0), window: scan(4) };
      },
      { sign, z },
    );
    console.log(id, checks);
    assert(checks.door > 13.5 && checks.door < 14.6);
    assert(checks.window > 1.6 && checks.window < 2.1);
    await p.keyboard.down("w");
    await p.keyboard.down("Shift");
    await p.waitForFunction(() => Math.abs(q.hero.position.x) > 17);
    await p.screenshot({ path: "analysis/interior-" + id + ".png" });
    await p.waitForFunction(() => Math.abs(q.hero.position.x) > 26.06);
    await p.keyboard.up("Shift");
    await p.keyboard.up("w");
    const pos = await p.evaluate(() => q.hero.position.toArray());
    console.log("counter", pos);
    assert(Math.abs(pos[0]) <= 26.4 && pos[1] > 0.1 && pos[1] < 0.25);
    await p.keyboard.down("s");
    await p.keyboard.down("Shift");
    await p.waitForFunction(() => Math.abs(q.hero.position.x) < 13.95);
    await p.keyboard.up("Shift");
    await p.keyboard.up("s");
    console.log("PASS entrance, floor, counter, window and exit", id);
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(e.message);
  throw e;
} finally {
  await browser.close();
}
