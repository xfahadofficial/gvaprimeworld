import { readdir, readFile, access, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { inspect, scan } from "../pipeline/scan.mjs";
import path from "node:path";
const scripts = [];
for (const dir of [
  ".",
  "branding",
  "pipeline",
  "rendering",
  "physics",
  "terrain",
  "tests",
]) {
  for (const name of await readdir(dir))
    if (/\.m?js$/.test(name)) scripts.push(path.join(dir, name));
}
for (const file of scripts) {
  const test = spawnSync(process.execPath, ["--check", file], {
    encoding: "utf8",
  });
  if (test.status !== 0) throw Error(test.stderr);
  const text = await readFile(file, "utf8");
  for (const [, name] of text.matchAll(
    /(?:from\s*|import\s*\()["']([^"'\s]+)["']/g,
  )) {
    if (name.startsWith("node:")) continue;
    const target = name.startsWith(".")
      ? path.resolve(path.dirname(file), name)
      : name.startsWith("/")
        ? "." + name
        : name === "three"
          ? "node_modules/three/build/three.module.js"
          : name.startsWith("three/addons/")
            ? name.replace("three/addons/", "node_modules/three/examples/jsm/")
            : "node_modules/" + name;
    await access(target);
  }
  for (const [, fileName] of text.matchAll(/["']([^"'\n]*?\.glb)["']/gi)) {
    if (fileName.startsWith("imports/")) await access(fileName);
    else if (
      !/[\/\\$+]/.test(fileName) &&
      fileName.length > 5 &&
      !file.startsWith("tests") &&
      !fileName.startsWith(".")
    )
      await access("../" + fileName);
  }
}
const report = [];
for (const dir of ["..", "imports"]) {
  for (const file of await readdir(dir))
    if (/\.glb$/i.test(file)) {
      const src = dir + "/" + file;
      try {
        report.push({ src, ...(await inspect(src)) });
      } catch (e) {
        report.push({ src, error: e.message });
        console.log("CHECK", src, e.message);
      }
    }
}
const drops = await scan({ game: "glbs", workspace: "../glbs" });
await writeFile(
  "analysis/assets-report.json",
  JSON.stringify({ report, drops }, null, 2),
);
console.log(
  "JS syntax and imports",
  scripts.length,
  "Base GLBs",
  report.length,
  "invalid",
  report.filter((r) => r.error).length,
  "Drops",
  drops.length,
);
if (report.some((r) => r.error)) process.exitCode = 1;
