import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
const p = await browser.newPage({ viewport: { width: 1152, height: 648 } });
const errors = [];
p.setDefaultTimeout(45000);
p.on("pageerror", (e) => {
  if (!errors.length) console.log(e.stack.slice(0, 500));
  errors.push(e.message);
});
p.on("console", (m) => {
  if (["error", "warning"].includes(m.type()))
    console.log(m.text().slice(0, 350));
  if (m.type() === "error") errors.push(m.text());
});
p.on("requestfailed", (r) => console.log("failed", r.url()));
const key = (k) => p.keyboard.press(k),
  shot = (name) => p.screenshot({ path: "analysis/p3-" + name + ".png" });
try {
  await p.goto(
    "http://127.0.0.1:5050/?play=sandbox&" + (process.argv[2] || "lite") + "&v=9",
  );
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
    undefined,
    { timeout: 125000 },
  );
  await p.evaluate(
    async () =>
      (window.q = {
        ...(await import("/player.js")),
        ...(await import("/city.js")),
        ...(await import("/core.js")),
        ...(await import("/drive.js")),
        ...(await import("/rendering/effects.js")),
        ...(await import("/terrain/race.js")),
      }),
  );
  console.log(
    "ready",
    await p.evaluate(() => ({
      fx: q.fxStats,
      npc: q.actors.filter((a) => a.type === "npc" && a.m.visible).length,
      cast: document.querySelectorAll("#cast button").length,
    })),
  );
  assert(await p.evaluate(() => q.fxStats.ready));
  await shot("start");
  await key("F4");
  await p.waitForSelector("#atlas:visible");
  await shot("atlas");
  await p.locator("#places button").first().click();
  await key("F4");
  await key("g");
  assert((await p.locator("#cast button").count()) >= 12);
  await p.locator("#cast button", { hasText: "Investigator" }).click();
  await p.waitForFunction(() => q.state.appearance.includes("police_man"));
  await key("l");
  await p.locator("#rides button", { hasText: "Highway" }).click();
  await p.waitForFunction(() => q.state.near && q.car.position.z < -310);
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await p.keyboard.down("w");
  await p.keyboard.down("Shift");
  await p.waitForFunction(() => q.raceState.active);
  await shot("race");
  await p.waitForFunction(() => q.raceState.progress >= 1);
  const lap = await p.evaluate(() => ({
    pos: q.car.position.toArray(),
    speed: q.dash.speed,
    fx: q.fxStats,
    lap: q.raceState,
    health: q.state.vehicleHealth,
    gl: q.renderer.getContext().getError(),
  }));
  console.log(lap);
  assert(
    lap.fx.played > 0 && lap.fx.draws > 0 && lap.health >= 98 && lap.gl === 0,
  );
  await p.keyboard.up("w");
  await p.keyboard.up("Shift");
  await key("t");
  await p.waitForFunction(() => q.dash.speed < 1);
  await key("Enter");
  await p.waitForFunction(() => !q.state.inside && !q.state.transitioning);
  await key("l");
  await p.locator("#rides button", { hasText: "freighter" }).click();
  await p.waitForFunction(() => q.state.nearRide?.ship);
  await key("Enter");
  await p.waitForFunction(() => q.state.ride?.ship);
  await p.keyboard.down("w");
  await p.waitForFunction(() => q.state.ride.speed > 8);
  await shot("port");
  assert.equal(errors.length, 0);
  console.log("PASS atlas, characters, race, Effekseer and freighter");
} catch (e) {
  console.log(
    await p
      .evaluate(() => ({
        status: document.getElementById("message")?.textContent,
        pos: window.q?.car.position.toArray(),
        ride: window.q?.state.ride?.name,
        fx: window.q?.fxStats,
      }))
      .catch(() => null),
  );
  await shot("failure").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
