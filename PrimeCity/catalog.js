import { T, V, scene, renderer, raw, release } from "./core.js";
import { fleet } from "./fleet.js";
import { drawBeach } from "./terrain/beach.js";
import { chart, metros, contains } from "./terrain/hubs.js";
import { drawBends } from "./navigation.js";
import { streets, crossings } from "./streets.js";
const el = (id) => document.getElementById(id),
  view = el("catalogView"),
  ctx = view.getContext("2d"),
  search = el("catalogSearch"),
  data = new WeakMap();
let selected,
  timer,
  version = 0;
function mapPreview({ x, z }) {
  ctx.fillStyle = "#164563";
  ctx.fillRect(0, 0, 820, 492);
  ctx.save();
  ctx.translate(410, 246);
  const scale = x < 125 ? 0.92 : 0.26;
  ctx.scale(scale, scale);
  ctx.translate(-x, -z);
  ctx.fillStyle = "#405453";
  ctx.fillRect(-1200, -500, 1325, 1000);
  const city = metros.find((c) => contains(c, x, z));
  if (city) {
    ctx.fillStyle = "#435857";
    ctx.fillRect(x - 1600, z - 950, 3200, 1900);
    if (city.sea) {
      ctx.fillStyle = "#164563";
      ctx.fill(city.sea, "evenodd");
    }
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#a4babb";
    ctx.stroke(city.atlas);
  } else if (x > 125 && x < 4400) drawBeach(ctx, null, 3);
  chart(ctx);
  drawBends(ctx);
  ctx.fillStyle = "#99baba";
  for (const v of streets) ctx.fillRect(v - 8, -221, 16, 442);
  for (const v of crossings) ctx.fillRect(-222, v - 8, 336, 16);
  ctx.restore();
  for (const [r, color] of [
    [41, "#ff4c9680"],
    [21, "white"],
    [15, "#ee2275"],
  ]) {
    ctx.beginPath();
    ctx.arc(410, 246, r, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
}
// Borrow the paused game's renderer. Cloned world objects share GPU resources.
const studio = new T.Scene(),
  eye = new T.OrthographicCamera(-2.5, 2.5, 1.5, -1.5, 0.01, 100);
studio.background = new T.Color(0x162138);
studio.add(new T.HemisphereLight(0xfffcff, 0xaacfff, 1.65));
for (const [x, color] of [
  [4, 0xfff1dc],
  [-4, 0x8ceaff],
]) {
  const sun = new T.DirectionalLight(color, 2.5);
  sun.position.set(x, 4, -x);
  studio.add(sun);
}
function renderModel(model, person, tower) {
  const holder = new T.Group();
  holder.add(model);
  studio.add(holder);
  try {
    studio.environment = scene.environment;
    const box = new T.Box3().setFromObject(holder, true),
      size = box.getSize(new V());
    if (box.isEmpty()) throw Error("Empty preview");
    const scale = Math.min(
      4.32 / Math.hypot(size.x, size.z),
      2.64 /
        (size.y + Math.hypot(size.x, size.z) * (person || tower ? 0.05 : 0.32)),
    );
    holder.scale.setScalar(scale);
    holder.position.copy(box.getCenter(new V())).multiplyScalar(-scale);
    eye.position.set(person ? 1 : 6, person || tower ? 0.45 : 3, -9);
    eye.lookAt(0, 0, 0);
    const surface = renderer.domElement,
      w = surface.width,
      h = surface.height,
      sw = Math.min(w, (h * 5) / 3),
      sh = sw * 0.6;
    eye.left = (-2.5 * w) / sw;
    eye.right = -eye.left;
    eye.top = (1.5 * h) / sh;
    eye.bottom = -eye.top;
    eye.updateProjectionMatrix();
    renderer.render(studio, eye);
    ctx.drawImage(surface, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, 820, 492);
  } finally {
    studio.remove(holder);
    holder.clear();
  }
}
async function preview(b, id) {
  const { car, person, ride, place, landmark } = data.get(b);
  let own;
  try {
    const shared = landmark ? scene.getObjectByName(landmark) : ride?.g;
    if (shared) renderModel(shared.clone(true), false, landmark);
    else if (place) mapPreview(place);
    else {
      own = await raw(
        person ? person.file : car === 21 ? "cache/park-21.glb" : fleet[car][1],
      );
      if (id !== version) return;
      own.rotation.y += person ? Math.PI : fleet[car][3] || 0;
      renderModel(own, !!person, false);
    }
    view.dataset.ready = "yes";
  } catch (err) {
    if (id === version) {
      el("status").textContent = "Preview unavailable";
      console.warn(b.textContent, err);
    }
  } finally {
    if (own) release(own);
  }
}
function choose(b) {
  if (selected === b) return;
  closeCatalog();
  if (!b) return;
  selected = b;
  b.classList.add("peek");
  const { car, person, ride, landmark } = data.get(b);
  el("previewKind").textContent = person
    ? "Character"
    : car != null
      ? "Garage"
      : ride?.space
        ? "Space shuttle"
        : ride?.kind || (landmark ? "Landmark" : "Local map");
  el("previewName").textContent =
    person?.name || fleet[car]?.[0] || ride?.name || b.textContent;
  el("confirmItem").textContent = person
    ? "Switch character"
    : car != null
      ? "Select car"
      : ride
        ? "Go to boarding point"
        : "Go to location";
  el("status").textContent = ride ? "On foot · Enter to board" : "";
  const id = version;
  timer = setTimeout(() => preview(b, id), 130);
}
export function catalog(b, meta) {
  meta.hidden = b.hidden;
  data.set(b, meta);
  b.onpointerenter = (e) => {
    if (e.pointerType === "mouse") choose(b);
  };
  b.onfocus = () => choose(b);
  let tap = false;
  b.onpointerdown = (e) => {
    tap = e.pointerType === "touch";
  };
  b.addEventListener(
    "click",
    (e) => {
      if (tap) {
        tap = false;
        e.stopImmediatePropagation();
        choose(b);
      }
    },
    true,
  );
}
export function closeCatalog() {
  version++;
  clearTimeout(timer);
  selected?.classList.remove("peek");
  selected = null;
  view.dataset.ready = "no";
  ctx.clearRect(0, 0, 820, 492);
}
function filter() {
  const group =
    el("garage").dataset.section === "locations"
      ? el("destinations")
      : el("modelsPanel");
  let first;
  for (const b of group.querySelectorAll("button")) {
    b.hidden =
      data.get(b).hidden ||
      !b.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
    if (!b.hidden) first ??= b;
  }
  el("noMatch").hidden = !!first;
  el("showcase").style.visibility = first ? "visible" : "hidden";
  choose(first);
  el("catalogScroll").scrollTop = 0;
}
search.oninput = filter;
const shortcuts = document.createElement("nav");
shortcuts.className = "catalogLinks";
search.after(shortcuts);
function jumps(travel) {
  shortcuts.replaceChildren();
  const groups = travel
    ? [
        ["Cities", "#rides .metro"],
        ["Space shuttle", "#rides button"],
        ["Airports", "#rides .terminal"],
      ]
    : [
        ["Cars", "#list button:not([hidden])"],
        ["Characters", "#cast button"],
      ];
  for (const [label, selector] of groups) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => {
      search.value = "";
      filter();
      const item = document.querySelector(selector);
      if (item) {
        item.scrollIntoView({ block: "start" });
        choose(item);
      }
    };
    shortcuts.append(b);
  }
}
el("confirmItem").onclick = () => selected?.onclick();
export function showCatalog(section) {
  el("garage").dataset.section = section;
  const travel = section === "locations";
  el("catalogTitle").textContent = travel ? "Locations" : "Garage";
  el("modelsPanel").hidden = travel;
  el("destinations").hidden = !travel;
  jumps(travel);
  search.placeholder = travel
    ? "Search cities, airports, shuttles…"
    : "Search cars and characters…";
  search.value = "";
  filter();
}
