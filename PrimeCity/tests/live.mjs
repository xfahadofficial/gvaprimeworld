import { chromium } from "playwright-core";
import { copyFile, unlink, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({ viewport: { width: 1152, height: 648 } });
const errors = [],
  mode = process.argv[2] || "lite";
const key = (k) => p.keyboard.press(k),
  shot = (n) => p.screenshot({ path: "analysis/" + mode + "-" + n + ".png" });
p.setDefaultTimeout(85000);
p.on("pageerror", (e) => {
  console.log(e.stack.slice(0, 470));
  errors.push(e.message);
});
p.on("console", (m) => {
  if (m.type() === "error") {
    console.log(m.text().slice(-860));
    errors.push(m.text());
  }
});
const created = [];
try {
  await p.goto("http://127.0.0.1:5050/?play=sandbox&" + mode + "&v=8");
  await p.waitForFunction(
    () =>
      window.ready ||
      document.querySelector("#message").textContent.includes("failed"),
  );
  if (!(await p.evaluate(() => window.ready)))
    throw Error(await p.locator("#message").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/core.js")),
      ...(await import("/player.js")),
      ...(await import("/drive.js")),
      ...(await import("/dispatch.js")),
      ...(await import("/city.js")),
      ...(await import("/story.js")),
    };
  });
  await shot("start");
  console.log(
    "READY",
    await p.evaluate(() => ({
      w: q.wheelState(),
      gpu: q.renderer.info.render.calls,
      lead: q.state.lead,
    })),
  );
  await key("p");
  await key("5");
  await shot("story");
  await key("Enter");
  await p.waitForFunction(() => !document.querySelector("#dialogue").hidden);
  await key("k");
  await p.waitForFunction(() => q.state.lead === 1);
  await p.waitForTimeout(650);
  await shot("dani");
  await key("k");
  await p.waitForFunction(() => q.state.lead === 0);
  await key("p");
  await key("Enter");
  if (mode === "lite") {
    const id = "gva-check-" + process.pid;
    for (const [dir, source] of [
      ["cars", "2020_ferrari_sf90_stradale.glb"],
      ["characters", "resident_evil_4_-_leon.glb"],
    ]) {
      const dest = "glbs/" + dir + "/" + id + ".GLB";
      await copyFile("../" + source, dest, constants.COPYFILE_EXCL);
      created.push(dest);
    }
    const invalid = "glbs/cars/" + id + "-bad.glb";
    await writeFile(invalid, "partial", { flag: "wx" });
    created.push(invalid);
    await key("g");
    await p.locator("#cast button", { hasText: id }).click();
    await p.waitForFunction(() => document.querySelector("#garage").hidden);
    await key("g");
    await p.locator("#list button", { hasText: id + "-bad" }).click();
    await p.waitForFunction(() => document.querySelector("#garage").hidden);
    assert(
      await p.evaluate(() => q.car.children.some((c) => c.userData.fallback)),
    );
    await key("g");
    await p.locator("#list button", { hasText: new RegExp(id + "$") }).click();
    await p.waitForFunction(() => document.querySelector("#garage").hidden);
    const result = await p.evaluate(() => ({
      w: q.wheelState(),
      align: q.car.children.find((c) => c.userData.alignment)?.userData
        .alignment,
    }));
    console.log("live import", result);
    assert(result.w.every((w) => w.bound));
    assert.equal(result.align.forward, "+Z");
    await shot("imported");
  }
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await p.keyboard.down("w");
  await p.waitForFunction(() => q.dash.speed > 16);
  await p.keyboard.down("a");
  await p.keyboard.down("Shift");
  await p.waitForFunction(() => Math.abs(q.wheelState()[0].angle) > 0.04);
  await p.keyboard.up("w");
  await p.keyboard.up("a");
  await p.keyboard.up("Shift");
  const drive = await p.evaluate(() => ({
    w: q.wheelState(),
    z: q.car.position.z,
  }));
  assert(
    drive.z < 57.5 &&
      drive.w.every((w) => w.spin !== 0) &&
      drive.w[2].angle === 0,
  );
  console.log("drive passed", drive.z);
  await shot("driving");
  if (mode !== "lite") {
    await p.evaluate(() => {
      q.body.setTranslation(new q.V(106, 0.66, 40), true);
      q.body.setRotation(
        new q.T.Quaternion().setFromAxisAngle(new q.V(0, 1, 0), -Math.PI / 2),
        true,
      );
      q.body.setLinvel(new q.V(), true);
    });
    await p.waitForTimeout(1600);
    await shot("coast");
  }
  assert.equal(errors.length, 0);
  console.log("PASS", mode);
} finally {
  await browser.close();
  for (const file of created) await unlink(file);
}
