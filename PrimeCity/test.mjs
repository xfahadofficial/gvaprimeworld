import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.setDefaultTimeout(150000);
p.on("pageerror", (e) => {
  console.log(e.stack);
  errors.push(e.message);
});
p.on("console", (m) => {
  if (m.type() === "error") {
    console.error(m.text().slice(-550));
    errors.push(m.text());
  }
});
try {
  await p.goto("http://127.0.0.1:5050/" + (process.argv[2] || ""));
  await p.waitForFunction(() => window.ready);
  await p.evaluate(async () => {
    const player = await import("/player.js"),
      drive = await import("/drive.js"),
      core = await import("/core.js");
    window.qa = { ...player, ...drive, ...core };
  });
  const report = async () =>
    console.log(
      await p.evaluate(() => ({
        assets: [...qa.loaded],
        kmh: qa.dash.speed,
        inside: qa.state.inside,
        position: qa.car.position.toArray(),
        rpm: qa.dash.rpm,
        tris: qa.renderer.info.render.triangles,
        draws: qa.renderer.info.render.calls,
      })),
    );
  await report();
  await p.screenshot({ path: "ocean-drive.png" });
  await p.keyboard.press("2");
  await p.waitForFunction(() => qa.state.weapon === 1);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => qa.state.inside);
  console.log("entered car");
  await p.keyboard.down("w");
  await p.waitForFunction(() => qa.dash.speed > 22);
  await p.keyboard.up("w");
  await report();
  await p.screenshot({ path: "drive.png" });
  await p.keyboard.press("t");
  await p.waitForFunction(() => qa.dash.speed < 3);
  await p.keyboard.press("g");
  await p.locator("#list button").nth(1).click();
  await p.waitForFunction(
    () =>
      document.getElementById("garage").hidden &&
      qa.car.getObjectByName("Pagani Huayra"),
  );
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => !qa.state.inside);
  console.log("Pagani swap and exit OK");
  await report();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
