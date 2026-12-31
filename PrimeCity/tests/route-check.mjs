import { verifySurface } from "./surface.mjs";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--renderer-process-limit=1"],
});
try {
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await p.goto("http://127.0.0.1:5050/?play=sandbox&lite&v=9");
  await p.waitForFunction(() => window.ready, undefined, { timeout: 115000 });
  await verifySurface(p);
} finally {
  await browser.close();
}
