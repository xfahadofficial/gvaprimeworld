// This script runs before the module graph and the first large GLB download.
(() => {
  const root = document.querySelector("#intro"),
    note = root.querySelector(".tip div");
  const tips = [
    "Hold Nitro for up to 110 extra km/h. Drift to refill faster.",
    "Walk into a tower lobby and ride the lift to the skyline.",
    "Start a drift to chase a new score in 60 seconds.",
    "Press M to open the map. Pick a destination to follow the route or travel there.",
    "Press K on foot to switch between Rafi and Dani.",
    "Hold Shift on a clear straight to boost. Brake before turning into a bend.",
    "Press V in your car to cycle through chase, hood and cockpit cameras.",
    "Use the phone to accept a job, check your next chapter or refill ammunition.",
    "Press R to recover a stuck vehicle near your current position.",
    "Break line of sight and leave the search area to lose the patrol.",
    "Find the marina, runway and spaceport in each region with L · Locations.",
    "Press Enter near a parked vehicle to take control. Stop before getting out.",
  ];
  let i = 0;
  try {
    i = Number(localStorage.getItem("prime.tip") || 0);
    if (!Number.isInteger(i) || i < 0 || i >= tips.length) i = 0;
  } catch {}
  function rotate(first = false) {
    let previousStart = -1;
    if (first)
      try {
        previousStart = Number(localStorage.getItem("prime.startTip") ?? -1);
      } catch {}
    const available = tips
      .map((_, n) => n)
      .filter((n) => n !== i && n !== previousStart);
    i = available[Math.floor(Math.random() * available.length)];
    if (first)
      try {
        localStorage.setItem("prime.startTip", i);
      } catch {}
    note.textContent = tips[i];
    try {
      localStorage.setItem("prime.tip", i);
    } catch {}
  }
  let timer;
  window.loadingCue.then(() => {
    rotate(true);
    timer = setInterval(rotate, 5500);
  });
  let mode = "sandbox",
    accept;
  const choose = root.querySelector("#chooseMode"),
    options = choose.querySelectorAll("[data-mode]");
  function select(value) {
    mode = value;
    for (const b of options)
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  }
  for (const b of options) b.onclick = () => select(b.dataset.mode);
  function play() {
    if (
      !accept ||
      window.landscapeBlocked ||
      !document.getElementById("film").hidden
    )
      return;
    const start = accept;
    accept = null;
    clearInterval(timer);
    root.hidden = true;
    window.dispatchEvent(new Event("primeStart"));
    start(mode);
  }
  root.querySelector("#begin").onclick = play;
  window.addEventListener(
    "keydown",
    (e) => {
      if (root.hidden) return;
      e.stopImmediatePropagation();
      if (e.key === "Tab") return;
      e.preventDefault();
      if (!accept || e.repeat) return;
      if (e.code === "ArrowLeft" || e.code === "Digit1") select("sandbox");
      if (e.code === "ArrowRight" || e.code === "Digit2") select("story");
      if (e.code === "Space" && e.target.dataset?.mode)
        select(e.target.dataset.mode);
      if (e.key === "Enter") play();
    },
    true,
  );
  window.showModes = (title, start) => {
    root.querySelector("#resumeChapter").textContent = title;
    function show() {
      root.querySelector(".connect").hidden = true;
      choose.hidden = false;
      accept = start;
    }
    if (document.getElementById("film").hidden) show();
    else window.addEventListener("filmFinished", show, { once: true });
    const direct = new URLSearchParams(location.search).get("play");
    if (["story", "sandbox"].includes(direct)) {
      select(direct);
      play();
    }
  };
})();
