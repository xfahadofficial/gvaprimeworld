import { T, V, scene, renderer, raw, release, keys, pressed } from "./core.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { models } from "./models.js";
import { assets } from "./config.js";
import { fleet, weapons } from "./fleet.js";
import { selectCar } from "./drive.js";
import { equip, wear, state } from "./player.js";
import { isCharacter } from "./people.js";
// An isolated, on-demand preview in the existing WebGL context. No animation
// clips run here. Filters use the same file paths as gameplay.
const $ = (id) => document.getElementById(id),
  panel = $("collection");
const display = new T.Scene(),
  eye = new T.PerspectiveCamera(39, 1, 0.01, 80);
display.environment = scene.environment;
display.background = new T.Color(0x171c2b);
display.add(new T.HemisphereLight(0xfffaff, 0xb3cdee, 1.45));
const light = new T.DirectionalLight(0xffeed9, 2.3);
light.position.set(4, 6, 3);
display.add(light);
const controls = new OrbitControls(eye, renderer.domElement);
controls.enabled = false;
controls.minDistance = 0.12;
controls.maxDistance = 18;
let item,
  version = 0,
  dirty = true,
  waiting = false;
controls.addEventListener("change", () => (dirty = true));
window.addEventListener("resize", () => (dirty = true));
const titles = ["All", "Cars", "Weapons", "People", "World", "Other"];
for (const model of models) {
  const f = model.file;
  model.car = fleet.findIndex((a) => a[1] === f);
  model.weapon = weapons.findIndex((a) => a[1] === f);
  model.name =
    fleet[model.car]?.[0] ||
    weapons[model.weapon]?.[0] ||
    f
      .split("/")
      .pop()
      .replace(/\.glb$/i, "")
      .replaceAll("_", " ");
  model.category =
    model.car >= 0
      ? 1
      : model.weapon >= 0
        ? 2
        : /city|junction/.test(f)
          ? 4
          : isCharacter(f)
            ? 3
            : 5;
  model.role =
    model.car >= 0
      ? "Garage"
      : model.weapon >= 0
        ? "Loadout"
        : {
            [assets.player]: "Player & pedestrians",
            [assets.police]: "Police & pedestrians",
            [assets.city]: "Building modules",
            [assets.skyline]: "River district",
            [assets.traffic]: "Traffic pack",
            "bajaj_pulsar_200fs_concept.glb": "Street prop",
          }[f] || (isCharacter(f) ? "Wearable model" : "Preview only");
}
async function view(entry) {
  if (waiting) return;
  const v = ++version;
  $("assetFile").textContent = entry.file;
  $("assetTitle").textContent = "Loading…";
  $("assetRole").textContent = entry.mb + " MB";
  $("applyAsset").hidden = true;
  release(item);
  item = null;
  dirty = true;
  try {
    const src = await raw(entry.file);
    if (v !== version) {
      release(src);
      return;
    }
    item = new T.Group();
    item.add(src);
    const b = new T.Box3().setFromObject(src),
      size = b.getSize(new V()),
      center = b.getCenter(new V());
    src.position.sub(center);
    item.scale.setScalar(3 / Math.max(size.x, size.y, size.z, 0.001));
    display.add(item);
    eye.position.set(2.6, entry.category === 4 ? 4.4 : 1.35, 4.8);
    controls.target.set(0, 0, 0);
    controls.update();
    dirty = true;
    $("assetTitle").textContent = entry.name;
    $("assetRole").textContent = entry.role + "   /   " + entry.mb + " MB";
    const apply = $("applyAsset");
    apply.hidden =
      entry.car < 0 && entry.weapon < 0 && !isCharacter(entry.file);
    apply.textContent =
      entry.car >= 0
        ? "Use vehicle"
        : isCharacter(entry.file)
          ? "Use character"
          : "Equip weapon";
    apply.onclick = async () => {
      if (waiting) return;
      if (
        isCharacter(entry.file) &&
        (state.inside || state.transitioning || state.move)
      ) {
        $("assetRole").textContent =
          "Exit your vehicle and finish your action first";
        return;
      }
      waiting = true;
      apply.textContent = "Loading…";
      try {
        if (entry.car >= 0) await selectCar(entry.car);
        else if (isCharacter(entry.file)) {
          // A heavy preview and its rig should never coexist in GPU memory.
          release(item);
          item = null;
          dirty = true;
          const fit = await wear(entry);
          if (fit === "fallback model") {
            waiting = false;
            apply.textContent = "Retry";
            $("assetRole").textContent = "Could not fit this model";
            return;
          }
        } else await equip(entry.weapon);
        waiting = false;
        toggleCollection();
      } catch (e) {
        waiting = false;
        apply.textContent = "Retry";
        console.error(e);
      }
    };
  } catch (e) {
    if (v === version) $("assetTitle").textContent = "Preview unavailable";
    console.warn(e);
  }
}
function filter(i) {
  $("files").replaceChildren();
  for (const [index, b] of [...$("filters").children].entries())
    b.classList.toggle("active", index === i);
  for (const entry of models.filter((m) => !fleet[m.car]?.unlisted && (i === 0 || m.category === i))) {
    const btn = document.createElement("button");
    btn.textContent = entry.name;
    btn.title = entry.file;
    btn.onclick = () => view(entry);
    $("files").append(btn);
  }
}
for (const [i, name] of titles.entries()) {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = () => filter(i);
  $("filters").append(b);
}
$("count").textContent = models.length + " LOCAL MODELS";
$("closeCollection").onclick = toggleCollection;
export function toggleCollection() {
  if (waiting) return;
  panel.hidden = !panel.hidden;
  controls.enabled = !panel.hidden;
  document.body.classList.toggle("browsing", !panel.hidden);
  pressed.clear();
  for (const k of Object.keys(keys)) keys[k] = false;
  if (!panel.hidden) {
    document.exitPointerLock();
    document.documentElement.classList.remove("clean");
    filter(0);
    view(models.find((m) => m.car === 0));
  } else {
    ++version;
    release(item);
    item = null;
    eye.clearViewOffset();
  }
}
export function collectionFrame() {
  if (panel.hidden) return false;
  if (dirty) {
    const w = innerWidth,
      h = innerHeight;
    eye.aspect = w / h;
    eye.setViewOffset(w, h, -$("library").offsetWidth * 0.49, 0, w, h);
    eye.updateProjectionMatrix();
    renderer.render(display, eye);
    dirty = false;
  }
  return true;
}
