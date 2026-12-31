import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  for (const touch of [true, false]) {
    const p = await b.newPage({
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: "reduce",
    });
    // Exercise the production intro independently of the large world downloads.
    await p.route("**/main.js", (route) =>
      route.fulfill({ contentType: "application/javascript", body: "" }),
    );
    await p.goto("http://127.0.0.1:5050/");
    const sizes = touch
      ? [
          [320, 614],
          [614, 620],
          [390, 844],
          [768, 1024],
          [1024, 768],
          [844, 390],
          [568, 320],
          [360, 640],
          [412, 915],
          [1024, 1366],
        ]
      : [
          [1366, 768],
          [1920, 810],
        ];
    await p.evaluate(() => {
      document.querySelector("#message").textContent =
        "Connecting to Prime World… Loading world assets (78%)";
      document.querySelector("#bar").value = 78;
      document.querySelector("#intro").style.setProperty("--done", "78%");
    });
    for (const mode of ["loading", "ready"]) {
      if (mode === "ready")
        await p.evaluate(() =>
          window.showModes("The Missing Hour", (m) => (window.started = m)),
        );
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        const result = await p.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect();
          const tip = box(".tip"),
            panel = box(".connect").height
              ? box(".connect")
              : box("#chooseMode");
          const art = box(".skyline");
          return [
            tip.bottom <= panel.top + 1 || tip.right <= panel.left + 1,
            panel.bottom <= innerHeight + 1,
            panel.right <= innerWidth + 1,
            art.height > 0,
            art.bottom <= panel.top,
            document.querySelector("#begin").innerText,
          ];
        });
        assert(
          result.slice(0, 5).every(Boolean),
          JSON.stringify({ mode, width, height, result }),
        );
        if (mode === "ready") assert.match(result[5], touch ? /Tap/ : /Enter/);
        await p.screenshot({
          path: "analysis/intro-" + width + "x" + height + "-" + mode + ".png",
        });
      }
    }
    if (touch) {
      await p.tap('[data-mode="story"]');
      await p.tap("#begin");
    } else await p.keyboard.press("Enter");
    assert.equal(
      await p.evaluate(() => window.started),
      touch ? "story" : "sandbox",
    );
    console.log(sizes.length, "viewports passed", touch ? "touch" : "desktop");
    await p.close();
  }
} finally {
  await b.close();
}
