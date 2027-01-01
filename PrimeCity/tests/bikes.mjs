import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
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
    "http://127.0.0.1:5050/?play=sandbox&" +
      (process.argv[2] || "lite") +
      "&hour=16",
    { waitUntil: "domcontentloaded" },
  );
  await p.waitForFunction(
    () =>
      window.ready ||
      document.getElementById("message").textContent.includes("failed"),
    null,
    { timeout: 210000 },
  );
  console.log("Ready", await p.locator("#message").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
    };
  });

  await p.evaluate(async () => {
    q.rides = (await import("/mobility.js")).rides;
    q.mix = (await import("/soundscape.js")).engineMix;
  });
  assert(
    await p.evaluate(
      () => q.scene.getObjectByName("Burj Khalifa").userData.imported,
    ),
  );
  const envelope = await p.evaluate(() => {
    const t = q.scene.getObjectByName("Burj Khalifa"),
      v = new q.V();
    let radius = 0;
    t.updateWorldMatrix(true, true);
    t.traverse((n) => {
      if (!n.isMesh) return;
      const pos = n.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i)
          .applyMatrix4(n.matrixWorld)
          .sub(t.position);
        radius = Math.max(radius, Math.hypot(v.x, v.z));
      }
    });
    return [radius, new q.T.Box3().setFromObject(t, true).max.y];
  });
  console.log("Imported Burj radius and height", envelope);
  assert(envelope[0] < 48 && Math.abs(envelope[1] - 828) < 0.1);
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  for (let i = 1; i <= 3; i++) {
    await key("v");
    await p.waitForFunction(view => q.state.view === view, i);
  }
  for (const [input, sign] of [["a", 1], ["d", -1]]) {
    await p.keyboard.down(input);
    await p.waitForFunction(
      sign => q.car.getObjectByName("SteeringRim")?.rotation.z * sign > .42,
      sign,
    );
    await shot("steer-" + input);
    await p.keyboard.up(input);
    await p.waitForFunction(
      () => Math.abs(q.car.getObjectByName("SteeringRim").rotation.z) < .02,
    );
  }
  await key("Enter");
  await p.waitForFunction(() => !q.state.inside && !q.state.transitioning);
  await wait(850);
  const bikes = await p.evaluate(() =>
    q.rides.filter((x) => x.kind === "bike").map((x) => x.name),
  );
  assert.equal(bikes.length, 5);
  for (const name of bikes) {
    await key("l");
    await p.locator("#rides button", { hasText: name }).first().click();
    await wait(650);
    await key("Enter");
    await p.waitForFunction((name) => q.state.ride?.name === name, name, {
      timeout: 15000,
    });
    const values = await p.evaluate(() =>
      q.state.ride.tires.map((t) => t.position.toArray()),
    );
    console.log(name, values);
    assert(values[0][2] < -0.5 && values[1][2] > 0.5);
    await p.keyboard.down("w");
    await p.keyboard.down("Shift");
    await p.waitForFunction(
      () => q.state.ride.speed > 6 && q.state.ride.nitro < 100,
    );
    await p.keyboard.up("Shift");
    await p.keyboard.up("w");
    await p.keyboard.down("Space");
    await p.waitForFunction(() => q.state.ride.speed < 4);
    await p.keyboard.up("Space");
    await key("v");
    await p.waitForFunction(() => q.state.ride.view === 1);
    await key("v");
    await p.locator("#riderMeter").waitFor({ state: "visible" });
    assert(
      await p.evaluate(
        () =>
          !q.hero.visible &&
          q.camera.position.distanceTo(q.state.ride.root.position) < 1.6,
      ),
    );
    await wait(350);
    assert(await p.evaluate(() => !q.renderer.getContext().isContextLost()));
    await shot(name.split(" ").join("-"));
    await key("v");
    await p.locator("#riderMeter").waitFor({ state: "hidden" });
    await key("Enter");
    await p.waitForFunction(() => !q.state.inside);
    await wait(500);
  }
  const mixes = await p.evaluate(() =>
    ["Ferrari SF90", "Toyota Corolla", "BMW M4"].map((name) =>
      [0, 1].map((throttle) => q.mix({ name, rpm: 3000, throttle })),
    ),
  );
  assert.equal(new Set(mixes.map(([a]) => a.order)).size, 3);
  for (const [idle, gas] of mixes)
    assert(gas.level > idle.level && gas.cutoff > idle.cutoff);
  console.log("PASS 5 bikes and 3 engine profiles");
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
