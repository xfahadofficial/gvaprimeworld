import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e);
  });
  await p.route("http://127.0.0.1:5050/test-cab*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>',
    }),
  );
  await p.goto("http://127.0.0.1:5050/test-cab?lite");
  await p.evaluate(async () => {
    const { renderer, V, T, pressed } = await import("/core.js");
    const { drawCabin } = await import("/rendering/cabin.js");
    const { travelTick } = await import("/travel.js");
    const { character } = await import("/rig.js");
    const { driverHands } = await import("/rendering/hands.js");
    const { assets } = await import("/config.js");
    const hands = [
      driverHands(await character(assets.player)),
      driverHands(await character(assets.police, true)),
    ];
    const r = {
      kind: "plane",
      root: new T.Group(),
      name: "Tokyo / Boeing 737",
      alt: 410,
      speed: 211,
      v: 58,
      turn: 0.3,
      yaw: -0.21,
      climb: 1.8,
    };
    window.draw = (kind) => {
      r.kind = kind;
      r.turn = kind === "traffic" ? 0 : 0.28;
      renderer.setClearColor(0x85bcdb);
      renderer.clear();
      drawCabin(r, hands[kind === "boat" ? 1 : 0]);
    };
    pressed.add("KeyF");
    travelTick(
      {},
      new V(624, 0, -1509),
      () => {},
      (ride) => (window.arrival = ride.gate),
    );
  });
  await p.getByText("Tokyo", { exact: true }).click();
  await p.waitForFunction(() => window.arrival);
  assert.equal(await p.evaluate(() => arrival.x), 83032.6);
  for (const kind of ["plane", "boat", "traffic"]) {
    await p.evaluate((kind) => {
      window.animate = () => {
        draw(kind);
        window.id = requestAnimationFrame(animate);
      };
      animate();
    }, kind);
    await p.waitForTimeout(400);
    await p.screenshot({ path: "analysis/test-" + kind + ".png" });
    await p.evaluate(() => cancelAnimationFrame(window.id));
  }
  assert.equal(errors.length, 0);
  console.log("Boarding and three cockpit renders passed");
} finally {
  await b.close();
}
