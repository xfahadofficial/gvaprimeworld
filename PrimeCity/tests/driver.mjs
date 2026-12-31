import { airportRuns } from "./airportRuns.mjs";

import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: [
    "--disable-extensions",
    "--js-flags=--optimize-for-size",
    "--enable-low-end-device-mode",
    "--enable-unsafe-swiftshader",
    "--renderer-process-limit=1",
  ],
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
  await key("Enter");
  await p.waitForFunction(() => q.state.inside);
  await wait(900);
  await p.evaluate(async () => {
    const { input } = await import("/controls.js");
    const { actors } = await import("/city.js");
    window.sports = actors.filter((a) => a.supercar);
    window.look = input;
    input.orbit = -1.96;
    input.elevation = -0.22;
    window.checkSeat = false;
    const draw = q.renderer.render.bind(q.renderer);
    q.renderer.render = (s, c) => {
      if (
        s === q.scene &&
        q.state.inside &&
        q.hero.visible &&
        q.hero.position.distanceTo(q.car.position) < 1.6
      )
        checkSeat = true;
      return draw(s, c);
    };
  });
  await wait(1000);
  await shot("driver");
  console.log(
    "seat",
    await p.evaluate(() => [
      checkSeat,
      q.hero.children.map((a) => a.userData.fit),
      sports.map((a) => [a.m.name, a.wheels.length, a.cruise]),
    ]),
  );
  if (
    !(await p.evaluate(
      () =>
        checkSeat && sports.some((a) => a.cruise > 0 && a.wheels.length > 1),
    ))
  )
    errors.push("seat or traffic");
  for (let i = 0; i < 3; i++) {
    await key("v");
    await wait(190);
  }
  await wait(400);
  await shot("emblem");
  await p.keyboard.down("a");
  await p.waitForFunction(() => Math.abs(q.dash.steer) > 0.06);
  await shot("grip");
  await p.keyboard.up("a");
  await key("v");
  await p.evaluate(() => {
    look.orbit = look.elevation = 0;
    q.stageWest({x:59075,z:-1619,yaw:Math.atan2(-21,-35),y:0});
  });
  await wait(1300)
  await shot("bastille-exit")
  await p.keyboard.down("w")
  try{
    await p.waitForFunction(()=>q.car.position.z>-1591,null,{timeout:13000})
    console.log("Bastille to expressway",await p.evaluate(()=>q.car.position.toArray()))
  }finally{await p.keyboard.up("w");await shot("bastille-merge")}
  await p.evaluate(()=>{
    q.stageWest({ x: 48300, z: -1581.3, yaw: -Math.PI / 2, y: 0 });
  });
  await wait(1100);
  const boost = process.argv.includes("--boost");
  if (boost) await p.keyboard.down("Shift");
  await p.keyboard.down("w");
  const samples = await p.evaluate(async (boost) => {
    const samples = [];
    let max = 0;
    const started = performance.now();
    let next = started + 3000;
    while (performance.now() - started < (boost ? 65000 : 96000)) {
      const now = await new Promise(requestAnimationFrame);
      max = Math.max(max, q.dash.speed);
      if (now > next) {
        samples.push([
          Math.round((now - started) / 1000),
          Math.round(q.dash.speed),
          q.dash.gear,
          q.car.position.x,
          q.car.position.z,
        ]);
        next += 3000;
      }
      if (max > (boost ? 310 : 318)) break;
    }
    return { samples, max };
  }, boost);
  console.log(boost ? "Boost" : "W only", JSON.stringify(samples));
  console.log(
    "express traffic",
    await p.evaluate(async () =>
      (await import("/city.js")).actors
        .filter((a) => a.express && a.m.visible)
        .map((a) => a.m.name),
    ),
  );
  await shot("speedrun");
  await p.keyboard.up("w");
  if (boost) await p.keyboard.up("Shift");
  if (samples.max <= (boost ? 300 : 315)) errors.push("Speed below target");
  if (process.argv.includes("--routes")) {
    await airportRuns(p, wait, shot, errors);
  }
  assert.equal(errors.length, 0, errors[0]);
} finally {
  await b.close();
}
