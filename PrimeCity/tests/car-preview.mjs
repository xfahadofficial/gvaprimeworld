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

  await p.evaluate(() => {
    document.getElementById("opening").pause();
  });
  for (const id of [23, 24, 25]) {
    const result = await p.evaluate(async (id) => {
      const { T, renderer } = await import("/core.js");
      const { vehicle } = await import("/fleet.js");
      const model = await vehicle(id);
      const scene = new T.Scene();
      scene.background = new T.Color(0x99aabb);
      const sun = new T.DirectionalLight(0xffffff, 3);
      sun.position.set(4, 6, -4);
      scene.add(model, sun, new T.HemisphereLight(0xffffff, 0x999999, 2));
      const camera = new T.PerspectiveCamera(39, 1.6, 0.01, 100);
      camera.position.set(3, 2, -5.5);
      camera.lookAt(0, 0.8, 0);
      renderer.setSize(640, 400);
      renderer.render(scene, camera);
      return {
        image: renderer.domElement.toDataURL(),
        wheels: model.userData.wheelNames,
      };
    }, id);
    console.log(id, result.wheels);
    (await import("node:fs")).writeFileSync(
      "analysis/car-" + id + ".png",
      Buffer.from(result.image.split(",")[1], "base64"),
    );
  }
} finally {
  await b.close();
}
