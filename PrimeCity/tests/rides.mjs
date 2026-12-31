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
const p = await b.newPage({ viewport: { width: 1152, height: 648 } });
const errors = [];
p.setDefaultTimeout(25000);
p.on("pageerror", (e) => {
  if (!errors.length) console.log(e.stack.slice(0, 600));
  errors.push(e.message);
});
p.on("console", (m) => {
  if (["error", "warning"].includes(m.type()))
    console.log(m.text().slice(0, 250));
  if (
    m.type() === "error" ||
    /Car fallback|Texture unavailable|CONTEXT_LOST/.test(m.text())
  )
    errors.push(m.text());
});
const key = (k) => p.keyboard.press(k),
  down = (k) => p.keyboard.down(k),
  up = (k) => p.keyboard.up(k);
try {
  await p.goto("http://127.0.0.1:5050/?play=sandbox&lite&v=8");
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
    undefined,
    { timeout: 110000 },
  );
  if (!(await p.evaluate(() => !!window.ready)))
    throw Error(await p.locator("#message").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/mobility.js")),
      ...(await import("/city.js")),
      ...(await import("/dispatch.js")),
    };
  });
  console.log(await p.evaluate(() => q.rides.map((r) => r.kind)));
  await key("f");
  await p.waitForTimeout(850);
  assert(await p.evaluate(() => !q.state.inside && !q.state.transitioning));
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await key("Enter");
  await p.waitForFunction(() => !q.state.inside && !q.state.transitioning);
  console.log("Enter car, exit, F unbound");
  for (const [name, kind] of [
    ["Bajaj", "bike"],
    ["Panzer", "tank"],
    ["Marina launch", "boat"],
    ["Coastal", "plane"],
  ]) {
    console.log("starting", kind);
    await key("l");
    await p.locator("#rides button", { hasText: name }).click();
    await p.waitForFunction((k) => q.state.nearRide?.kind === k, kind);
    await key("Enter");
    await p.waitForFunction((k) => q.state.ride?.kind === k, kind);
    await down("w");
    if (kind === "plane") await down("ArrowUp");
    await p.waitForFunction(
      (k) => (k === "plane" ? q.state.ride.alt > 7 : q.state.ride.speed > 18),
      kind,
    );
    await up("w");
    if (kind === "plane") await up("ArrowUp");
    await p.screenshot({ path: "analysis/vehicle-" + kind + ".png" });
    const d = await p.evaluate(() => {
      const r = q.state.ride;
      return {
        speed: r.speed,
        alt: r.alt,
        pos: r.root.position.toArray(),
        dist: r.root.position.distanceTo(r.home),
      };
    });
    console.log(kind, d);
    assert(d.dist > 0.5);
    if (kind === "tank") {
      await down("q");
      await p.waitForFunction(() => q.state.ride.turret.rotation.y > 0.18);
      await up("q");
    }
    await key("t");
    await p.waitForFunction(() => !q.state.ride.speed && !q.state.ride.alt);
    await key("Enter");
    await p.waitForFunction(() => !q.state.inside);
  }
  await down("w");
  await p.waitForFunction(() => q.hero.position.z < 94);
  await up("w");
  await p.evaluate(() => {
    const a = q.actors.find((a) => a.type === "traffic" && !a.siren);
    a.m.position.copy(q.hero.position);
    a.m.position.x -= 2.5;
    a.body.setTranslation(a.m.position, true);
  });
  await p.waitForFunction(() => !!q.state.nearRide?.traffic);
  await key("Enter");
  await p.waitForFunction(() => q.state.ride?.kind === "traffic");
  console.log("Traffic takeover passed");
  await key("t");
  await p.waitForFunction(() => q.state.ride.speed === 0);
  await key("Enter");
  await p.waitForFunction(() => !q.state.inside);
  await p.evaluate(() => Object.assign(q.heat, q.newCase()));
  await p.waitForFunction(() => !q.state.wanted);
  await key("l");
  await p.locator("#rides button", { hasText: "Panzer" }).click();
  await p.waitForFunction(() => q.state.nearRide?.kind === "tank");
  await key("Enter");
  await p.waitForFunction(() => q.state.ride?.kind === "tank");
  await p.evaluate(() => q.pressed.add("Fire"));
  await p.waitForFunction(() => q.state.ride.cool > 0 && q.heat.stars >= 3);
  console.log("Cannon trigger passed");
  assert(!errors.length);
} catch (e) {
  console.log(
    await p
      .evaluate(() => ({
        message: document.getElementById("message").textContent,
        ride: window.q?.state?.ride?.kind,
        near: window.q?.state?.nearRide?.name,
        inside: window.q?.state?.inside,
        garage: document.getElementById("garage").hidden,
        status: document.getElementById("status").textContent,
      }))
      .catch(() => null),
  );
  await p
    .screenshot({ path: "analysis/vehicle-test-failure.png" })
    .catch(() => {});
  throw e;
} finally {
  await b.close();
}
