import { spawnSync } from "node:child_process";
import fs from "node:fs";
for (const [id, file] of [
  [21, "../mclaren_p1_gtr_senna.glb"],
  [2, "../1994_ferrari_f355_berlinetta.glb"],
  [4, "../bmw_vision_neue_klasse.glb"],
  [5, "imports/porsche_992_gt3_r.glb"],
]) {
  const result = spawnSync(
    process.execPath,
    [
      "tools/assetpack/node_modules/gltfpack/cli.js",
      "-i",
      file,
      "-o",
      "cache/park-" + id + ".glb",
      "-si",
      id === 21 ? "0.21" : "0.18",
      "-sa",
      "-kn",
      "-noq",
    ],
    { encoding: "utf8" },
  );
  if (result.status) throw Error(result.stderr.slice(-300));
  console.log(id, fs.statSync("cache/park-" + id + ".glb").size);
}
