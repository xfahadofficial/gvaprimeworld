import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: [
    "--disable-extensions",
    "--js-flags=--optimize-for-size",
    "--disable-background-networking",
    "--enable-low-end-device-mode",
    "--enable-unsafe-swiftshader",
    "--renderer-process-limit=1",
  ],
});
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
const timer = setTimeout(() => b.close(), 185000);
p.on("crash", () => console.log("renderer crash"));
p.on("requestfailed", (r) => console.log(r.url().slice(0, 130), r.failure()));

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
  assert(await p.evaluate(() => window.ready));
  console.log("Ready", await p.locator("#message").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
    };
  });

  await p.evaluate(async () => {
    Object.assign(q, await import("/city.js"), await import("/mobility.js"));
    q.visitRide({ gate: new q.V(624.6, 0.04, -1509), yaw: 0 });
  });
  console.log("at gate");
  await p.waitForSelector("#course:visible");
  console.log("departures");
  await key("f");
  await p.waitForSelector("#boarding[open]");
  await key("Escape");
  await p.waitForSelector("#boarding[open]", {state:"detached"});
  await p.waitForSelector("#course:visible");
  await key("f");
  await p.waitForSelector("#boarding[open]");
  console.log("boarding");
  await shot("departures");
  await p.locator("#boarding button").filter({ hasText: "Tokyo" }).click();
  await p.waitForFunction(() =>
    document.querySelector("#course").textContent.includes("Tokyo"),
  );
  console.log("Arrived", await p.evaluate(() => q.hero?.position.x));
  await p.evaluate(() =>
    q.visitRide(q.rides.find((r) => r.name === "Tokyo / Boeing 737")),
  );
  await p.waitForFunction(
    () => q.state.nearRide?.name === "Tokyo / Boeing 737",
  );
  await key("Enter");
  await p.waitForFunction(() => q.state.ride?.kind === "plane");
  for (let i = 1; i <= 2; i++) {
    await key("v");
    await p.waitForFunction((n) => q.state.ride.view === n, i);
  }
  await wait(500);
  await shot("runway");
  await key("j");
  await p.keyboard.down("w");
  await p.keyboard.down("ArrowUp");
  const metrics = () =>
    p.evaluate(() => {
      const r = q.state.ride;
      return [
        r.name,
        r.destination,
        r.alt,
        r.speed,
        r.root.position.z,
        r.grounded,
      ];
    });
  try {
    await p.waitForFunction(
      () => q.state.ride.alt > 110 && q.state.ride.root.position.z < -550,
      null,
      { timeout: 85000 },
    );
  } finally {
    console.log(await metrics());
    await shot("flight");
  }
  await p.keyboard.up("w");
  await p.keyboard.up("ArrowUp");
  assert.equal((await metrics())[1], 1);
  await key("v")
  await p.waitForFunction(()=>q.state.ride.view===0)
  await p.evaluate(()=>{
   const r=q.state.ride
   r.dynamics.reset(new q.V(30000,828,-24000),Math.PI)
   r.dynamics.craft.setLinvel(new q.V(0,0,105))
  })
  await wait(1450)
  await shot("horizon")
  console.log('Navigation',await p.locator('#course').innerText(),await metrics())
  assert((await p.locator('#course').innerText()).includes("°"))
  await p.evaluate(()=>{const mode=document.getElementById("weatherMode");mode.value="rain";mode.dispatchEvent(new Event("change"))})
  await wait(600)
  await shot("forecast")
  await p.evaluate(()=>{
     q.state.ride.airPin={x:31500,z:-21500,name:"Custom waypoint"}
  })
  await p.waitForFunction(()=>document.querySelector("#course").innerText.includes("Custom waypoint"))
  await key("j")
  await p.waitForFunction(()=>!q.state.ride.airPin)
  assert.equal(errors.length, 0);
} finally {
  clearTimeout(timer);
  await b.close();
}
