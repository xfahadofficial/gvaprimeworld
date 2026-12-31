// Re-run after adding local models. Only filenames and dimensions of the files are indexed.
import fs from "node:fs";
const list = [];
for (const dir of ["../", "imports/"]) {
  for (const f of fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".glb"))) {
    list.push({
      file: (dir === "../" ? "" : dir) + f,
      mb: (fs.statSync(dir + f).size / 1048576).toFixed(1),
    });
  }
}
fs.writeFileSync(
  "models.js",
  "export const models = " + JSON.stringify(list, null, 2) + ";\n",
);
