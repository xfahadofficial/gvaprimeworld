import { climate } from "./rendering/climate.js";
import { touchControls } from "./touch.js";
let updateTouch;
import { quality } from "./quality.js";
import * as T from "three";

let due = 0,
  panel,
  deck,
  pads,
  rim,
  label;
const pref = (name, fallback) =>
  localStorage.getItem("prime." + name) ?? fallback;
const save = (name, value) => localStorage.setItem("prime." + name, value);
quality.frameCap = Math.min(240, Math.max(0, Number(pref("fps", 0)) || 0));
export function skipFrame(now) {
  if (!quality.frameCap) return false;
  if (now < due - 0.8) return true;
  const step = 1000 / quality.frameCap;
  due = (now - due >= step ? now : due) + step;
  return false;
}
export const paused = () => !!panel?.open;
export let sensitivity = Number(pref("look", 1));
export function setupDashboard(
  s,
  available,
  clear,
  perf,
  canvas,
  recover,
  position,
) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "./dashboard.css";
  document.head.append(link);
  if (!document.querySelector('meta[name="viewport"]')) {
    const meta = document.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width,initial-scale=1";
    document.head.append(meta);
  }
  document.body.insertAdjacentHTML(
    "beforeend",
    `
  <dialog id="options" aria-label="Game settings">
    <small>GVA &nbsp; / &nbsp; PRIME WORLD</small>
    <h2>Game settings</h2>
    <label>Weather<select id="weatherMode"><option value="auto">Dynamic</option><option value="clear">Clear</option><option value="overcast">Overcast</option><option value="rain">Rain</option><option value="mist">Mist</option></select></label>
    <label>Frame limit <select id="fpsCap">${[0, 24, 30, 40, 45, 60, 75, 90, 120, 144, 165, 240].map((f) => '<option value="' + f + '">' + (f ? f + " FPS" : "Unlimited") + "</option>").join("")}</select></label>
    <label>Graphics <select id="gfx"><option value="auto">Auto</option><option value="lite">Lite</option><option value="high">High · Original textures</option></select></label>
    <button id="applyGfx" hidden>Reload with new graphics</button>
    <label>Performance monitor <input type="checkbox" id="showStats"></label>
    <label>Look speed <input type="range" min=".3" max="2" step=".1" id="lookGain"></label>
    <label>Mobile controls <input type="checkbox" id="mobileMode"></label>
    <label>Button size <input type="range" min="38" max="72" id="padSize"></label>
    <label>Sound effects<input type="range" id="effectsLevel" min="0" max="100"></label><label>Voiceovers<input id="narrate" type="checkbox"></label><form id="cmd"><label>Console <input id="command" autocomplete="off" placeholder="Type help"></label><output id="reply">help · fps · position · vehicle · resume</output></form>
    <button id="continueGame" class="primePlay">Resume</button>
  </dialog>
  <div id="driveDeck" hidden>
    <svg viewBox="-32 -32 64 64" stroke="currentColor" fill="none" stroke-width="5">
      <circle r="28"/><path d="M-27 -6 Q0 -12 27 -6 M0 0 V27 M-25 -6 L0 3 L25 -6"/><circle r="8" fill="#132033"/><path stroke="#72ffdc" d="M-4 -28 H4"/>
    </svg>
    <div><b></b><br>W S &nbsp; Power / brake<br>Shift &nbsp; Boost &nbsp; · &nbsp; R &nbsp; Recover</div>
  </div>
  <div id="pads" hidden><div class="padLeft"></div><div class="padRight"></div><button id="gearMenu" class="primePause" aria-label="Pause"></button></div>`,
  );
  const el = (id) => document.getElementById(id);
  panel = el("options");
  deck = el("driveDeck");
  pads = el("pads");
  rim = deck.querySelector("svg");
  label = deck.querySelector("b");
  function toggle() {
    clear();
    if (paused()) {
      panel.close();
      return;
    }
    if (!available()) return;
    document.exitPointerLock();
    document.documentElement.classList.remove("clean");
    panel.showModal();
  }
  panel.oncancel = (e) => {
    e.preventDefault();
    toggle();
  };
  el("continueGame").onclick = el("gearMenu").onclick = toggle;
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Escape" && (paused() || available())) {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (!e.repeat) toggle();
        return;
      }
      if (paused()) {
        e.stopImmediatePropagation();
        return;
      }
      if (
        e.code === "KeyR" &&
        !e.repeat &&
        available() &&
        s.inside &&
        !s.transitioning
      ) {
        e.stopImmediatePropagation();
        recover();
      }
    },
    true,
  );
  // Browser may consume Escape to release the mouse instead of sending a key.
  let locked = false;
  document.addEventListener("pointerlockchange", () => {
    if (
      locked &&
      !document.pointerLockElement &&
      document.hasFocus() &&
      available()
    )
      toggle();
    locked = !!document.pointerLockElement;
  });
  const gfx = el("gfx");
  gfx.value = quality.mode;
  gfx.onchange = () => (el("applyGfx").hidden = gfx.value === quality.mode);
  el("applyGfx").onclick = () => (location.search = "?" + gfx.value);
  const weather = el("weatherMode");
  weather.value =
    new URLSearchParams(location.search).get("weather") ||
    pref("weather", "auto");
  climate.mode = weather.value || "auto";
  weather.onchange = () => {
    climate.mode = weather.value;
    save("weather", weather.value);
  };
  const cap = el("fpsCap");
  cap.value = quality.frameCap;
  cap.onchange = () => {
    due = 0;
    quality.frameCap = Number(cap.value);
    save("fps", cap.value);
  };
  const look = el("lookGain");
  look.value = sensitivity;
  look.oninput = () => {
    sensitivity = Number(look.value);
    save("look", look.value);
  };
  const monitor = el("showStats");
  monitor.checked = pref("perf", "0") === "1";
  perf.hidden = !monitor.checked;
  monitor.onchange = () => {
    perf.hidden = !monitor.checked;
    save("perf", +monitor.checked);
  };
  const mobile = el("mobileMode"),
    size = el("padSize");
  mobile.checked =
    pref("touch", matchMedia("(pointer:coarse)").matches ? "1" : "0") === "1";
  size.value = pref("button", 46);
  mobile.onchange = () => {
    pads.hidden = !mobile.checked;
    save("touch", +mobile.checked);
  };
  size.oninput = () => {
    pads.style.setProperty("--button", size.value + "px");
    document.body.style.setProperty("--padOffset", 2 * size.value + 22 + "px");
    save("button", size.value);
  };
  pads.hidden = !mobile.checked;
  size.oninput();
  el("cmd").onsubmit = (e) => {
    e.preventDefault();
    const cmd = el("command"),
      key = cmd.value.trim().toLowerCase();
    const p = s.ride?.root.position || position();
    const commands = {
      fps: quality.fps + " FPS · " + quality.ms + " ms",
      vehicle: s.ride?.name || (s.inside ? "Car" : "On foot"),
      position: p
        ? [p.x, p.y, p.z].map((v) => v.toFixed(1)).join(" / ")
        : "Location unavailable",
      help: "fps · position · vehicle · resume",
      resume: "Resumed",
    };
    el("reply").textContent = Object.hasOwn(commands, key)
      ? commands[key]
      : "Unknown command. Type help.";
    cmd.value = "";
    if (key === "resume") toggle();
  };
  updateTouch = touchControls(pads, available);
  let point;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" && available()) {
      e.preventDefault();
      point = e;
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== point?.pointerId || !e.buttons) return;
    window.onmousemove?.({
      buttons: 1,
      movementX: e.clientX - point.clientX,
      movementY: e.clientY - point.clientY,
    });
    point = e;
  });
  canvas.addEventListener("lostpointercapture", () => (point = null));
}

const exhaust = new T.Group();
const burnTime = { value: 0 };
const plume = new T.ConeGeometry(1, 1, 16, 10, true)
  .translate(0, 0.5, 0)
  .rotateX(Math.PI / 2);
for (const side of [-1, 1]) {
  for (const [color, radius, length, opacity] of [
    [0x496eff, 0.18, 1.65, 0.55],
    [0xff5e11, 0.14, 1.22, 0.73],
    [0xfffda0, 0.08, 0.68, 1],
  ]) {
    const jet = new T.Mesh(
      plume,
      new T.ShaderMaterial({
        uniforms: {
          clock: burnTime,
          hue: { value: new T.Color(color) },
          strength: { value: opacity },
        },
        vertexShader:
          "uniform float clock;varying vec2 v;void main(){v=uv;vec3 p=position;p.xy*=1.+.14*sin(uv.y*25.-clock*37.+uv.x*12.57);p.x+=.09*p.z*p.z*sin(clock*25.+5.*p.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}",
        fragmentShader:
          "uniform float clock,strength;uniform vec3 hue;varying vec2 v;void main(){float w=sin(v.x*37.7+sin(v.y*14.-clock*35.)*2.+clock*12.);float a=1.-smoothstep(.08,.91,v.y+.17*w);gl_FragColor=vec4(mix(vec3(1.,.95,.7),hue,smoothstep(.0,.4,v.y)),strength*a*(.84+.16*w));}",
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: false,
      }),
    );
    jet.position.x = 0.46 * side;
    jet.scale.set(radius, radius, length);
    exhaust.add(jet);
  }
}
export function instruments(s, d, car, length, name) {
  updateTouch?.(s);
  const sf90 = !s.ride && name === "Ferrari SF90";
  deck.hidden = !s.inside || ["rocket", "plane", "boat"].includes(s.ride?.kind);
  exhaust.visible = false;
  if (deck.hidden) return;
  const r = s.ride,
    active = r || d;
  rim.style.transform =
    "rotate(" + -155 * (r ? r.turn : d.steer * 1.6) + "deg)";
  label.textContent = active.boost ? "BOOST ACTIVE" : "A D   /   STEER";
  if (!active.boost) return;
  const model = r?.root || car;
  if (exhaust.parent !== model) model.add(exhaust);
  exhaust.visible = true;
  burnTime.value = performance.now() * 0.001;
  exhaust.position.set(
    0,
    r
      ? r.space
        ? 6.1
        : r.kind === "plane"
          ? r.length * 0.09
          : r.ship
            ? 2
            : 0.55
      : sf90
        ? 0.035
        : -0.19,
    (r?.length ||
      (r
        ? { traffic: 4.2, tank: 5.9, bike: 2, plane: 7, boat: r.ship ? 30 : 6 }[
            r.kind
          ]
        : length)) *
      0.5 +
      (r?.space ? -1.6 : sf90 ? -0.12 : 0.03),
  );
  const factor = r?.space ? 6 : r?.length ? Math.max(1, r.length * 0.11) : 1;
  exhaust.scale.set(
    r?.kind === "bike" ? 0.26 : r?.space ? 3.45 : sf90 ? 0.54 : factor,
    factor,
    factor *
      (0.9 +
        Math.min(0.66, active.speed / 250) +
        Math.sin(performance.now() * 0.071) * 0.22 +
        Math.sin(performance.now() * 0.113) * 0.15),
  );
}
