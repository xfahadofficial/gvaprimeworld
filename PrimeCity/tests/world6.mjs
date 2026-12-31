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
p.setDefaultTimeout(90000);
const watchdog = setTimeout(() => b.close(), 295000);
watchdog.unref();
const errors = [];
p.on("crash", () => console.log("Renderer crashed"));
p.on("requestfailed", (r) => console.log(r.url(), r.failure()));
p.on("pageerror", (e) => {
  if (!errors.length) console.log(e.stack);
  errors.push(e.message);
});
p.on("console", (m) => {
  if (m.type() === "error") {
    if (!errors.length) console.log(m.text().slice(0, 500));
    errors.push(m.text());
  }
});
const key = (k) => p.keyboard.press(k),
  shot = (n) => p.screenshot({ path: "analysis/p6-" + n + ".png" }),
  wait = (ms) => p.waitForTimeout(ms);
await p.addInitScript(() => {
  window.addEventListener(
    "webglcontextlost",
    () => console.error("GPU context lost"),
    true,
  );
  window.audioTest = { cues: [] };
  const original = window.AudioContext;
  window.AudioContext = class extends original {
    constructor(...args) {
      super(...args);
      window.audioTest.ctx = this;
    }
  };
  if (window.speechSynthesis) {
    const say = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (m) => {
      window.audioTest.cues.push(m.text);
      say(m);
    };
  }
});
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
  );
  console.log("ready");
  await p.evaluate(async () => {
    window.q6 = {
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
    };
  });
  console.log("mapped");
  await key("F4");
  await wait(160);
  await shot("map");
  await key("F4");
  const go = async (name) => {
    await key("l");
    await p
      .locator("#rides button", { hasText: name }).first()
      .click({ timeout: 10000 });
    await wait(700);
  };
  for (const name of ["Paris · Champ de Mars", "Tokyo · Shibuya", "Dubai · Downtown"]) {
    await go(name);
    await p.keyboard.down("w");
    await wait(680);
    await p.keyboard.up("w");
    console.log(name, await p.evaluate(() => q6.hero.position.toArray()));
    await shot(name.split(" ")[0]);
    assert(await p.evaluate(() => Math.abs(q6.hero.position.y) < 0.4));
  }
  await go("Dubai / Rocket 01");
  await key("Enter");
  await p.waitForFunction(() => q6.state.ride?.kind === "rocket", null, {
    timeout: 6000,
  });
  await p.keyboard.down("Shift");
  await key("w");
  await wait(1300);
  await shot("launch");
  await p.waitForFunction(
    () => q6.state.ride.flight === "Escape" && q6.state.ride.altKm > 420,
    null,
    { timeout: 75000 },
  );
  assert(
    await p.evaluate(() => q6.state.ride.kmps >= q6.state.ride.escapeKmps),
  );
  await shot("escape");
  await key("Space");
  await p.waitForFunction(() => q6.state.ride.flight === "Docked", null, {
    timeout: 75000,
  });
  await key("Enter");
  await wait(700);
  await shot("station");
  console.log("deck", await p.evaluate(() => q6.hero.position.toArray()));
  assert(await p.evaluate(() => !q6.state.inside && q6.hero.position.y > 639));
  await key("Enter");
  await wait(300);
  await key("s");
  await p.waitForFunction(() => q6.state.ride?.flight === "Ready", null, {
    timeout: 75000,
  });
  await p.keyboard.up("Shift");
  await key("Enter");
  await wait(400);
  console.log("return OK");
  await go("Tokyo · Shibuya");
  await key("Enter");
  await p.waitForFunction(() => q6.state.inside, null, { timeout: 10000 });
  await wait(900);
  await p.keyboard.down("Shift");
  await p.keyboard.down("w");
  await wait(560);
  await shot("final-boost");
  await p.keyboard.up("Shift");
  await p.keyboard.up("w");
  for (let i = 0; i < 3; i++) {
    await key("v");
    await wait(190);
  }
  await wait(400);
  await shot("cockpit");
  console.log(
    "audio",
    await p.evaluate(() => [audioTest.ctx?.state, audioTest.cues]),
  );
  assert(
    await p.evaluate(
      () =>
        audioTest.ctx?.state === "running" &&
        document.body.classList.contains("inCab"),
    ),
  );
  assert(await p.evaluate(() => !q6.renderer.getContext().isContextLost()));
  assert.equal(errors.length, 0, errors[0] || "");
} finally {
  await b.close();
}
