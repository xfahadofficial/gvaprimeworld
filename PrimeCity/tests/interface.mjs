import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
const p = await b.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});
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
    "http://127.0.0.1:" +
      (process.env.PORT || 5050) +
      "/?" +
      (process.argv[2] || "lite") +
      "&hour=16",
    { waitUntil: "domcontentloaded" },
  );
  await p.locator("#rotateGate[open]").waitFor();
  await shot("portrait-rotate");
  await p.setViewportSize({ width: 844, height: 390 });
  assert.equal(await p.locator("#skipFilm").count(), 0);
  await p.waitForFunction(
    () => document.querySelector("#opening").currentTime > 0,
  );
  await shot("mobile-film");
  await p.evaluate(
    () => (document.getElementById("opening").currentTime = 7.65),
  );
  await p.locator(".launchPanel .tip").waitFor();
  await wait(500);
  await shot("intro-cue");
  await key("Escape");
  assert(await p.locator("#film").isVisible());
  await p.waitForFunction(() => document.getElementById("film").hidden, null, {
    timeout: 90000,
  });
  await p.locator("#chooseMode").waitFor({ timeout: 265000 });
  await shot("mobile-entry");
  await p.locator('[data-mode="sandbox"]').tap();
  await p.locator("#begin").tap();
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

  const button = (code) => p.locator('#pads [data-code="' + code + '"]');
  await p.locator(".stick").waitFor({ state: "visible" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForFunction(
    () => window.landscapeBlocked && document.querySelector("#rotateGate").open,
  );
  await shot("portrait");
  await p.setViewportSize({ width: 844, height: 390 });
  await p.waitForFunction(() => !window.landscapeBlocked);
  await p.locator("#map").tap();
  await p.locator("#atlas").waitFor({ state: "visible" });
  await wait(1400);
  await shot("mobile-atlas");
  await p.locator("#resume").tap();
  console.log(
    "crowd",
    await p.evaluate(async () => [
      ...new Set(
        (await import("/city.js")).actors
          .filter((a) => a.type === "npc")
          .map((a) => a.m.userData.source),
      ),
    ]),
  );
  await key("g");
  await p.locator("#bikes button").first().waitFor({ state: "attached" });
  assert.equal(await p.locator("#bikes button").count(), 5);
  assert.equal(await p.locator("#list button:not([hidden])").count(), 20);
  await p.getByRole("button", { name: "Bikes", exact: true }).click();
  await wait(800);
  await shot("garage13");
  await key("g");
  await key("m");
  await p.locator("#primePlaylist").waitFor();
  assert.equal(
    await p.locator(".spotifyLinks a").getAttribute("href"),
    "spotify:collection:playlists",
  );
  await shot("music13");
  await key("m");
  await button("Enter").tap();
  await p.waitForFunction(() => q.state.inside);
  await p.setViewportSize({ width: 844, height: 390 });
  await button("KeyW").waitFor({ state: "visible" });
  await wait(800);
  console.log(
    await button("KeyV").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [
        innerWidth,
        innerHeight,
        visualViewport.width,
        visualViewport.height,
        visualViewport.scale,
        r.toJSON(),
        document
          .elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          .map((e) => e.tagName + e.id),
      ];
    }),
  );
  await shot("mobile-outside");
  for (let i = 0; i < 3; i++) {
    await button("KeyV").tap();
    await p.waitForFunction((i) => q.state.view === i + 1, i);
    await wait(210);
  }
  await p.waitForFunction(() => q.state.view === 3);
  await shot("mobile");
  await key("m");
  await p.locator("#primePlaylist").waitFor();
  await shot("cabmusic13");
  await key("m");
  await p.locator("#primePlaylist").waitFor({ state: "hidden" });
  const touch = await p.context().newCDPSession(p);
  const points = await Promise.all(
    ["KeyW", "KeyA"].map(async (code, id) => {
      const { x, y, width, height } = await button(code).boundingBox();
      return { x: x + width / 2, y: y + height / 2, id };
    }),
  );
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: points,
  });
  await p.waitForFunction(
    () => q.keys.KeyW && q.keys.KeyA && Math.abs(q.dash.steer) > 0.05,
  );
  await shot("mobile-turn");
  console.log(
    "throttle + steering",
    await p.evaluate(() => [q.dash.speed, q.dash.steer]),
  );
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await p.waitForFunction(() => !q.keys.KeyW && !q.keys.KeyA);
  await p.locator("#worldMusic .onAir").waitFor({ timeout: 5000 });
  await shot("mobile-radio");
  await key("/");
  await p.locator("#roadHud button").tap();
  console.log("Pause pressed");
  await p.locator("#options[open]").waitFor();
  await p.locator("#continueGame").tap();
  await p.locator("#options").waitFor({ state: "hidden" });
  assert.equal(errors.length, 0);
} finally {
  await b.close();
}
