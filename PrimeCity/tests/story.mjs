import assert from "node:assert/strict";
import { chapters, storyJob, cameras, inCone } from "../story.js";
const c = cameras[0],
  at = (angle, d) => ({
    x: c.x + d * Math.cos(angle),
    z: c.z + d * Math.sin(angle),
  });
assert(inCone(c, at(c.angle, 12)));
assert(!inCone(c, at(c.angle, 40)));
assert(!inCone(c, at(c.angle + 1, 12)));
c.offline = 10;
assert(!inCone(c, at(c.angle, 12)));
c.offline = 0;
for (let i = 0; i < chapters.length; i++) {
  const job = storyJob(i);
  for (const [n, g] of chapters[i].stops.entries()) {
    const inside = g.mode === "park";
    assert.equal(
      job.tick(0.1, g, inside, 0, false, 1 - g.lead, g.camera),
      undefined,
    );
    if (g.camera !== undefined)
      assert.equal(job.tick(0.1, g, false, 0, false, g.lead), undefined);
    if (inside)
      assert.equal(job.tick(0.1, g, true, 0, true, g.lead), undefined);
    assert.equal(
      job.tick(0.1, g, inside, 0, false, g.lead, g.camera),
      n === 2 ? "paid" : g.alarm ? "alarm" : "next",
    );
  }
  assert(!job.goal);
}
console.log(
  "PASS · CCTV cone, range and offline state, all chapter gates and roles",
);
