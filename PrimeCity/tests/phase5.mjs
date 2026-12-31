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
  shot = (name) => p.screenshot({ path: "analysis/p5-" + name + ".png" });
try {
  await p.goto(
    "http://127.0.0.1:5050/?play=sandbox&" + (process.argv[2] || "lite") + "&hour=17",
  );
  const progress = setInterval(
    () =>
      p
        .locator("#message")
        .textContent({ timeout: 5000 })
        .then((t) => console.log("startup", t))
        .catch(() => {}),
    20000,
  );
  progress.unref();
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
    undefined,
    { timeout: 125000 },
  );
  clearInterval(progress);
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
    "loaded",
    await p.evaluate(() => [
      q.loaded.size,
      document.querySelectorAll("#rides button").length,
    ]),
  );
  await key("p");
  await p.waitForSelector("#phone:visible");
  await p.waitForTimeout(800);
  await shot("phone");
  await key("p");
  await key("Escape");
  await p.waitForSelector("#options:visible");
  await key("Escape");

  await key("F4");
  await p.waitForSelector("#atlas:visible");
  await shot("map");
  await key("F4");
  const select = async (name) => {
    await key("l");
    await p.locator("#rides button", { hasText: name }).click();
  };
  await select("South Beach · Ocean Dr");
  await p.waitForFunction(() => q.hero.position.x > 2300);
  await p.evaluate(() => {
    q.state.health = 0;
    q.state.downCause = "crash";
  });
  await p.waitForFunction(() => q.state.health > 0);
  assert(await p.evaluate(() => q.hero.position.x > 2300));
  console.log("local crash OK");
  for (const [label, kind] of [
    ["Paris / Type 90", "tank"],
    ["Tokyo / Super Yacht", "boat"],
    ["Prime / Marina Yacht", "boat"],
  ]) {
    await select(label);
    await p.waitForFunction((kind) => q.state.nearRide?.kind === kind, kind);
    await key("Enter");
    await p.waitForFunction(() => q.state.ride);
    if (kind === "boat") {
      await p.keyboard.down("w");
      await p.waitForFunction(() => q.state.ride.speed > 3);
      await p.keyboard.up("w");
      assert(await p.evaluate(() => q.state.ride.root.position.x > 127));
    }
    await shot(label.includes("Marina") ? "marina" : kind);
    await key("r");
    await p.waitForTimeout(350);
    await key("Enter");
    await p.waitForFunction(() => !q.state.inside);
    console.log(label, "OK");
  }
  await select("Dubai / Discovery");
  await p.waitForTimeout(800);
  console.log(
    "gate",
    await p.evaluate(() => [q.hero.position.toArray(), q.state.nearRide?.name]),
  );
  await key("Enter");
  await p.waitForFunction(() => q.state.ride);
  await p.keyboard.down("ArrowUp");
  await p.keyboard.down("w");
  await p.keyboard.down("Shift");
  await p.waitForFunction(() => q.state.ride.alt > 1);
  await shot("flight");
  console.log(
    "flight",
    await p.evaluate(() => [
      q.state.ride.name,
      q.state.ride.speed,
      q.state.ride.alt,
      q.state.ride.boost,
    ]),
  );
  await p.keyboard.up("ArrowUp");
  await p.keyboard.up("w");
  await p.keyboard.up("Shift");
  const before = await p.evaluate(() => q.state.ride.root.position.x);
  await key("r");
  await p.waitForTimeout(500);
  assert(
    Math.abs((await p.evaluate(() => q.state.ride.root.position.x)) - before) <
      5,
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
