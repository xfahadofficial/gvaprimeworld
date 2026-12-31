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
    "http://127.0.0.1:5050/?" + (process.argv[2] || "lite") + "&hour=16",
    { waitUntil: "domcontentloaded" },
  );

  await p.locator("#chooseMode").waitFor({ timeout: 145000 });
  await key("ArrowRight");
  await shot("modes");
  await key("Enter");
  await p.waitForFunction(() => window.ready);
  await p.waitForFunction(() => !document.getElementById("objective").hidden);
  console.log("story", await p.locator("#job").textContent());
  await p.evaluate(async () => {
    window.q = {
      ...(await import("/city.js")),
      ...(await import("/player.js")),
      ...(await import("/core.js")),
      ...(await import("/drive.js")),
      ...(await import("/dispatch.js")),
    };
  });
  console.log("town", await p.evaluate(() => q.actors.length));
  await shot("story");
  await key("m");
  await p.locator("#atlas").waitFor({ state: "visible" });
  await wait(1250);
  await shot("atlas");
  await p.locator("#storyPin").click();
  await p.locator("#places button", { hasText: "Pacific 01" }).first().click();
  await p.locator("#waypoint").click();
  await p.waitForFunction(() =>
    /Turn|Destination/.test(document.getElementById("directions").textContent),
  );
  console.log("GPS", await p.locator("#directions").textContent());
  await shot("turns");
  await key("m");
  await wait(1300);
  await p.mouse.click(410, 210);
  await p.locator("#goTo").click();
  await p.waitForFunction(() => document.getElementById("atlas").hidden);
  await wait(650);
  console.log("Go to", await p.evaluate(() => q.hero.position.toArray()));
  await key("p");
  await p.locator("#phone").waitFor({ state: "visible" });
  await key("p");

  for (const name of ["Dubai · Deira", "Paris · Bastille", "Tokyo · Ginza"]) {
    await key("l");
    await p
      .locator("#rides button", { hasText: name })
      .click({ timeout: 15000 });
    await wait(2900);
    const values = await p.evaluate(() => {
      const pos = q.hero.position;
      return [
        pos.toArray(),
        q.actors
          .filter((a) => a.regional || a.type === "officer")
          .map((a) => [
            a.type,
            Math.round(pos.distanceTo(a.m.position)),
            a.m.visible,
          ]),
        q.actors.filter((a) => a.type === "npc" && a.m.visible).length,
      ];
    });
    console.log(name, JSON.stringify(values));
    assert(
      values[1].some(([type, , visible]) => type === "traffic" && visible),
    );
    assert(
      values[1].some(([type, , visible]) => type === "officer" && visible),
    );
    assert(values[2] > 0);
    await shot("unit-" + name.split(" ")[0]);
  }
  await p.evaluate(() => q.heat.report(q.hero.position, 2, true));
  await wait(1600);
  console.log(
    "police",
    await p.evaluate(() =>
      q.actors
        .filter((a) => a.regional)
        .map((a) => [
          a.m.visible,
          a.cruise,
          a.siren.map((m) => m.visible),
          a.m.position.distanceTo(q.hero.position),
        ]),
    ),
  );
  assert.equal(errors.length, 0, errors[0]);
} finally {
  await b.close();
}
