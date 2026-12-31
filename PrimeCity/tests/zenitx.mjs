import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 791, height: 366 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  let loads = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (req) => {
    if (req.url().endsWith("/main.js")) loads++;
  });
  await page.addInitScript(() =>
    new MutationObserver(() => {
      if (document.querySelector("#intro.showProgress"))
        window.cueTime ??= document.querySelector("video").currentTime;
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    }),
  );
  await page.goto("http://127.0.0.1:5050/?lite", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(
    () => document.querySelector("video").currentTime > 5,
  );
  assert.equal(await page.locator("video").evaluate((v) => v.videoWidth), 1920);
  assert.equal(loads, 0);
  assert.equal(await page.locator("#filmSound").count(), 0);
  assert.equal(
    await page
      .locator("#opening")
      .evaluate((v) => getComputedStyle(v).objectFit),
    "cover",
  );
  console.log(
    "initial muted",
    await page.locator("#opening").evaluate((v) => v.muted),
  );
  await page.touchscreen.tap(300, 145);
  await page.waitForFunction(() => {
    const v = document.querySelector("#opening");
    return !v.muted && !v.paused;
  });
  console.log("Sound playing after first gesture");
  assert(!(await page.locator(".tip").isVisible()));
  await page.locator(".tip").waitFor({ timeout: 6000 });
  const time = await page.evaluate(() => window.cueTime);
  console.log("ZenitX end", time);
  // requestVideoFrameCallback can run one 30 fps frame before presentation.
  assert(time >= 7 - 1 / 30 && time < 7.6);
  await page.waitForFunction(() => document.querySelector("#bar").value >= 5);
  const tip = await page.locator(".tip div").textContent();
  await page.evaluate(() => {
    const video = document.querySelector("video");
    video.addEventListener("timeupdate", () => {
      if (
        video.currentTime >= 23 &&
        !video.ended &&
        document.querySelector("#bar").getClientRects().length
      )
        window.sunsetBar = true;
    });
  });
  await page.waitForTimeout(650);
  await page.screenshot({ path: "analysis/zenitx-start.png" });
  await page.waitForFunction(
    (t) => document.querySelector(".tip div").textContent !== t,
    tip,
  );
  await page.waitForFunction(
    () => document.querySelector("video").currentTime > 23,
  );
  assert.equal(loads, 1);
  console.log(
    await page.evaluate(() => ({
      time: document.querySelector("video").currentTime,
      bar: window.sunsetBar,
      ended: document.querySelector("video").ended,
    })),
  );
  assert(
    await page.evaluate(
      () =>
        window.sunsetBar ||
        document.querySelector("#bar").getClientRects().length > 0,
    ),
  );
  await page.screenshot({ path: "analysis/zenitx-sunset.png" });
  assert.deepEqual(errors, []);
  console.log("PASS single game load, rotating tips, sunset progress");
} finally {
  await browser.close();
}
