import { chromium } from "playwright-core";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width: 512, height: 360 } });
const log = [],
  fail = [];
p.on("pageerror", (e) => fail.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error" || m.text().includes("Texture unavailable"))
    fail.push(m.text().slice(0, 250));
});
try {
  // Load the real import map in an empty test document without booting the city.
  const html = await fs.readFile("index.html", "utf8");
  await p.route("**/decode.html*", (r) =>
    r.fulfill({
      contentType: "text/html",
      body:
        "<html><head>" +
        html.match(/<script type="importmap">[\s\S]*?<\/script>/)[0] +
        "</head><body></body></html>",
    }),
  );
  await p.goto("http://127.0.0.1:5050/decode.html?lite");
  await p.evaluate(async () => {
    window.mods = {
      ...(await import("/core.js")),
      ...(await import("/fleet.js")),
    };
  });
  const { report } = JSON.parse(
    await fs.readFile("analysis/assets-report.json"),
  );
  for (const { src } of report) {
    const file = src.replace(/^\.\.\//, "");
    try {
      const row = await p.evaluate(async (f) => {
        const { fleet, vehicle, raw, T, release } = mods;
        const index = fleet.findIndex((r) => r[1] === f);
        const root = index < 0 ? await raw(f) : await vehicle(index);
        if (root.userData.fallback) throw Error("fallback");
        let meshes = 0;
        const textures = new Set();
        root.traverse((n) => {
          if (n.isMesh) {
            meshes++;
            for (const mat of Array.isArray(n.material)
              ? n.material
              : [n.material]) {
              for (const tex of Object.values(mat))
                if (tex?.isTexture && !tex.isRenderTargetTexture) {
                  if (!tex.image?.width) throw Error("missing texture");
                  textures.add(tex);
                }
            }
          }
        });
        const hubs = root.userData.wheelNames?.filter(
          (id) => id && root.getObjectByName(id),
        ).length;
        const centers = root.userData.wheelNames?.map((id) =>
          id
            ? new T.Box3()
                .setFromObject(root.getObjectByName(id))
                .getCenter(new T.Vector3())
                .toArray()
                .map((n) => +n.toFixed(3))
            : null,
        );
        if (
          index >= 0 &&
          !centers?.every(
            (c, i) =>
              c &&
              Math.abs(c[0]) >= 0.48 &&
              (i % 2 === 1) === c[0] > 0 &&
              c[1] > 0.18 &&
              c[1] < 0.49 &&
              Math.abs(c[2]) > 0.6 &&
              c[2] < 0 === i < 2,
          )
        )
          throw Error("Bad axle centers " + JSON.stringify(centers));
        const result = {
          file: f,
          meshes,
          textures: textures.size,
          hubs,
          centers,
        };
        release(root);
        return result;
      }, file);
      log.push(row);
      if (log.length % 10 === 0) console.log("Decoded", log.length);
    } catch (e) {
      fail.push([file, e.message.slice(0, 260)]);
    }
  }
  await fs.writeFile(
    "analysis/decode-report.json",
    JSON.stringify({ log, fail }, null, 2),
  );
  console.log({
    decoded: log.length,
    vehicles: log.filter((x) => x.hubs !== undefined).length,
    fourHubs: log.filter((x) => x.hubs === 4).length,
    errors: fail.slice(0, 4),
  });
  assert.equal(fail.length, 0);
  assert.equal(log.length, report.length);
} finally {
  await b.close();
}
