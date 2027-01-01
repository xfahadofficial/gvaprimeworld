import { keys, pressed } from "./core.js";
// One pointer per thumb. Keep drags captured even when they leave the pad.
export function touchControls(pads, available) {
  const left = pads.querySelector(".padLeft"),
    right = pads.querySelector(".padRight");
  let mode = "",
    release = [],
    held = new Set();
  const send = (code, on) => {
    if (on === held.has(code)) return;
    if (on) held.add(code);
    else held.delete(code);
    if (code === "aim" || code === "fire") {
      keys[code] = on;
      if (on && code === "fire") pressed.add("Fire");
    } else
      window.dispatchEvent(
        new KeyboardEvent(on ? "keydown" : "keyup", { code, cancelable: true }),
      );
  };
  const clear = () => {
    for (const fn of release) fn();
    for (const key of held) send(key, false);
  };
  window.addEventListener("blur", clear);
  function button(target, code, text) {
    const b = document.createElement("button");
    target.append(b);
    b.dataset.code = code;
    b.textContent = text;
    let id;
    b.onpointerdown = (e) => {
      if (!available() || id != null) return;
      e.preventDefault();
      id = e.pointerId;
      b.setPointerCapture(id);
      send(code, true);
    };
    const up = () => {
      if (id != null) send(code, false);
      id = null;
    };
    b.onlostpointercapture = b.onpointercancel = b.onpointerup = up;
    release.push(up);
  }
  const shortcuts = document.createElement("div");
  shortcuts.className = "travelKeys";
  pads.append(shortcuts);
  button(shortcuts, "KeyG", "Garage");
  button(shortcuts, "KeyL", "Places");
  function stick() {
    const pad = document.createElement("div");
    pad.className = "stick";
    left.append(pad);
    const thumb = document.createElement("span");
    pad.append(thumb);
    let id;
    function move(e) {
      if (id !== e.pointerId) return;
      const r = pad.getBoundingClientRect(),
        x = ((e.clientX - r.left) / r.width) * 2 - 1,
        y = ((e.clientY - r.top) / r.height) * 2 - 1;
      const d = Math.max(1, Math.hypot(x, y));
      thumb.style.transform =
        "translate(" + (x / d) * 64 + "%," + (y / d) * 64 + "%)";
      for (const [key, v] of [
        ["KeyW", -y],
        ["KeyS", y],
        ["KeyA", -x],
        ["KeyD", x],
      ])
        send(key, v / d > 0.29);
      send("ShiftLeft", Math.hypot(x, y) > 0.86);
    }
    pad.onpointerdown = (e) => {
      if (!available() || id != null) return;
      e.preventDefault();
      id = e.pointerId;
      pad.setPointerCapture(id);
      move(e);
    };
    pad.onpointermove = move;
    const stop = () => {
      id = null;
      thumb.style.transform = "";
      for (const code of ["KeyW", "KeyS", "KeyA", "KeyD", "ShiftLeft"])
        send(code, false);
    };
    release.push(stop);
    pad.onlostpointercapture = pad.onpointercancel = pad.onpointerup = stop;
  }
  return (s) => {
    const next =
      pads.hidden ||
      document.querySelector("#options[open],#phone:not([hidden])")
        ? "off"
        : s.inside
          ? s.ride?.glide
            ? "glide"
            : s.ride?.space
              ? "shuttle"
              : s.ride?.kind || "car"
          : "walk";
    if (mode === next) {
      if (mode === "walk") {
        const b = right.querySelector(".role");
        if (b) b.textContent = s.terminal ? "CCTV" : "Switch";
      }
      return;
    }
    clear();
    release = [];
    mode = next;
    left.replaceChildren();
    right.replaceChildren();
    if (mode === "off") return;
    const walk = mode === "walk",
      launch = mode === "rocket" || mode === "shuttle",
      flying = mode === "plane" || mode === "glide" || launch;
    if (walk) stick();
    else {
      button(left, "KeyA", "◀");
      button(left, "KeyD", "▶");
    }
    const layout = walk
      ? [
          ["role", "Switch"],
          ["KeyP", "Phone"],
          ["KeyZ", "View"],
          ["Enter", "Enter"],
          ["KeyR", "Reload"],
          ["Space", "Jump"],
          ["aim", "Aim"],
          ["fire", "Fire"],
        ]
      : [
          ["Enter", "Exit"],
          ["KeyV", "Camera"],
          ["KeyR", "Reset"],
          ["ShiftLeft", "Nitro"],
          ...(flying
            ? [
                ["ArrowUp", "↑"],
                ["ArrowDown", "↓"],
              ]
            : [["Space", mode === "boat" ? "Stop" : "Drift"]]),
          ["KeyS", launch ? "Return" : "Brake"],
          ["KeyW", launch ? "Launch" : "GAS"],
        ];
    if (mode === "shuttle")
      layout.splice(4, 2, ["KeyO", "Orbit"], ["KeyJ", "Airport"]);
    if (launch) button(left, "KeyU", "Time");
    if (mode === "glide") {
      layout[3] = ["Space", "Brake"];
      layout[6] = ["KeyO", "Auto"];
    }
    if (mode === "rocket")
      layout.splice(4, 2, ["Space", "Dock"], ["KeyO", "Orbit"]);
    if (mode === "car" || ["traffic", "bike"].includes(mode)) {
      button(left, "KeyH", "Lights");
      button(left, "KeyX", "Engine");
      button(left, "BracketLeft", "◀◀");
      button(left, "BracketRight", "▶▶");
      const swap = document.createElement("button");
      swap.textContent = "Controls";
      swap.className = "swapPedals";
      swap.onclick = () => {
        document.body.classList.toggle("leftDrive");
        swap.blur();
      };
      left.append(swap);
    }
    if (mode === "tank") {
      layout[4] = ["fire", "Fire"];
      button(left, "KeyQ", "↶");
      button(left, "KeyE", "↷");
    }
    left.classList.toggle("tank", mode === "tank");
    for (const [code, text] of layout) {
      if (code !== "role") button(right, code, text);
      else {
        const b = document.createElement("button");
        b.className = "role";
        b.textContent = s.terminal ? "CCTV" : "Switch";
        b.onclick = () => {
          if (!available()) return;
          const key = s.terminal ? "KeyI" : "KeyK";
          send(key, true);
          send(key, false);
        };
        right.append(b);
      }
    }
  };
}
