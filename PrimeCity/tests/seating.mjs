import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
const p = await b.newPage({ viewport: { width: 480, height: 270 } });
const errors = [];
p.on("pageerror", (e) => {
  if (!errors.length) console.log(e.stack);
  errors.push(e.message);
});
p.on("console", (m) => {
  if (/fallback|context lost/i.test(m.text()))
    console.log(m.text().slice(0, 180));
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
  if (process.argv[3] && process.argv[3] !== "rides")
    await p.route("**/main.js", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "import {heroReady} from '/player.js';await heroReady;window.ready=true",
      }),
    );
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

  const { writeFileSync } = await import("node:fs");
  p.on("crash", () => console.log("Page crash"));
  const group = process.argv[3] || "rides";
  const names = await p.evaluate(async (group) => {
    const q = (window.q = {});
    for (const m of ["player", "core", "fleet", "mobility", "seats", "city"])
      Object.assign(q, await import("/" + m + ".js"));
    const { T, renderer: r, hero, rides, fleet } = q;
    r.setAnimationLoop(null);
    r.setPixelRatio(1);
    r.setSize(336, 160, false);
    r.autoClear = false;
    r.setRenderTarget(null);
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 500);
    scene.add(hero);
    const gray = new T.MeshNormalMaterial({ side: T.DoubleSide }),
      red = new T.MeshBasicMaterial({ color: 0xff3420 });
    const all = new Map();
    for (const ride of rides) all.set(ride.name.split(" / ").at(-1), ride);
    for (const a of q.actors.filter((a) => a.type === "traffic"))
      all.set(a.m.name || a.m.geometry.uuid.slice(0, 6), {
        root: a.m,
        kind: "traffic",
        supercar: a.supercar,
        name: a.m.name,
      });
    const list =
      group === "rides"
        ? [...all.values()]
        : fleet.map(([name], i) => ({ name, i })).slice(+group, +group + 12);
    const sheet = document.createElement("canvas");
    sheet.width = 896;
    sheet.height = Math.ceil(list.length / 4) * 124;
    const c = sheet.getContext("2d");
    window.sheet = sheet;
    window.checkSeat = async (j) => {
      if (r.getContext().isContextLost()) throw Error("context");
      const a = list[j],
        root = a.root || new T.Group();
      if (!a.root) {
        const m = await q.vehicle(a.i);
        if (m.userData.fallback) throw Error(a.name);
        m.position.y = -0.545;
        root.add(m);
      }
      root.position.set(0, 0, 0);
      root.traverse((o) => {
        if (o.isMesh) o.frustumCulled = false;
      });
      root.quaternion.identity();
      root.visible = true;
      scene.add(root);
      root.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(root, true),
        center = bounds.getCenter(new T.Vector3()),
        size = bounds.getSize(new T.Vector3());
      const seat = q.seatFor(a.root ? a : null, a.name);
      q.showDriver(root, seat, 0, 0.3, a.kind === "bike");
      const h = Math.max(size.y, size.z / 2.1, 1.55) * 0.56;
      cam.left = -h * 2.1;
      cam.right = h * 2.1;
      cam.top = h;
      cam.bottom = -h;
      cam.position.copy(center);
      cam.position.x -= 110;
      cam.lookAt(center);
      cam.updateProjectionMatrix();
      hero.visible = false;
      scene.overrideMaterial = gray;
      r.setClearColor(0x243048);
      r.clear();
      r.render(scene, cam);
      root.visible = false;
      hero.visible = true;
      hero.traverse((o) => {
        if (o.isMesh) o.frustumCulled = false;
      });
      r.clearDepth();
      scene.overrideMaterial = red;
      r.render(scene, cam);
      const x = (j % 4) * 224,
        y = Math.floor(j / 4) * 124;
      if (r.getContext().isContextLost()) throw Error("context lost");
      c.drawImage(r.domElement, x, y, 224, 106);
      c.fillStyle = "#152031";
      c.fillRect(x, y + 106, 224, 18);
      c.fillStyle = "white";
      c.font = "12px Arial";
      c.fillText(j + " " + a.name, x + 6, y + 120);
      q.hideDriver();
      scene.remove(root);
      if (!a.root) q.release(root);
      return [
        j,
        a.name,
        ...center.toArray().map((n) => n.toFixed(2)),
        ...size.toArray().map((n) => n.toFixed(2)),
      ];
    };
    return list.length;
  }, group);
  console.log(names);
  for (let i = 0; i < names; i++) {
    console.log("checking", i);
    console.log(...(await p.evaluate((i) => checkSeat(i), i)));
    if (i % 6 === 5 || i === names - 1)
      writeFileSync(
        "analysis/seating-" + group + ".png",
        Buffer.from(
          await p.evaluate(() => sheet.toDataURL().split(",")[1]),
          "base64",
        ),
      );
  }
  assert.equal(errors.length, 0);
} finally {
  await b.close();
}
