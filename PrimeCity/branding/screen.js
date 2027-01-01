(() => {
  const by = (id) => document.getElementById(id),
    gate = by("rotateGate"),
    film = by("film"),
    video = by("opening");
  const mobile =
    matchMedia("(pointer:coarse)").matches ||
    navigator.userAgentData?.mobile ||
    /Android|iPhone|iPad|iPod/.test(navigator.userAgent);
  const direct = ["story", "sandbox"].includes(
    new URLSearchParams(location.search).get("play"),
  );
  const root = by("intro"),
    cue = 7; // First frame after the ZenitX fade.
  root.classList.toggle("mobileFilm", mobile);
  let ended = direct,
    fallback = false;
  window.themeOn = true;
  let startLoading;
  window.loadingCue = new Promise((resolve) => {
    startLoading = resolve;
  });
  function reveal() {
    if (root.classList.contains("showProgress")) return;
    startLoading();
    root.classList.add("showProgress");
  }
  if (direct) reveal();
  function frame(_, meta) {
    if (ended) return;
    if (meta.mediaTime >= cue) reveal();
    else video.requestVideoFrameCallback(frame);
  }
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame);
  video.ontimeupdate = () => {
    if (video.currentTime >= cue) reveal();
  };
  // Ask for audible playback first. If autoplay was denied, restore the
  // soundtrack within the first actual user gesture, before fullscreen.
  function unlock() {
    if (!fallback || ended || !window.themeOn) return;
    video.muted = false;
    fallback = false;
    sync();
  }
  for (const type of ["pointerup", "click", "keydown"])
    window.addEventListener(type, unlock, true);

  function finish() {
    if (ended) return;
    ended = true;
    video.pause();
    film.hidden = true;
    if (video.readyState >= 1 && video.currentTime < 22)
      video.currentTime = 22.6;
    root.prepend(video);
    reveal();
    window.dispatchEvent(new Event("filmFinished"));
  }
  function sync() {
    const blocked = (window.landscapeBlocked = Boolean(
      mobile && innerHeight > innerWidth,
    ));
    if (blocked) {
      if (!gate.open) {
        window.dispatchEvent(new Event("blur"));
        gate.showModal();
      }
    } else if (gate.open) gate.close();
    if (ended) return;
    if (blocked || document.hidden) {
      video.pause();
      return;
    }
    if (video.paused)
      video.play().catch((e) => {
        if (ended || e.name === "AbortError") return;
        if (e.name === "NotAllowedError") {
          if (!video.muted) {
            video.muted = true;
            fallback = true;

            sync();
          }
          return;
        }
        if (e.name !== "NotSupportedError") finish();
      });
  }
  // Browsers may require a fullscreen gesture or may not support locking.
  async function landscape() {
    if (!mobile) return;
    try {
      if (!document.fullscreenElement)
        await document.documentElement.requestFullscreen?.();
      await screen.orientation?.lock?.("landscape");
    } catch {}
    if (window.landscapeBlocked)
      by("rotateTip").textContent =
        "Enable auto-rotate, then turn your device sideways.";
    sync();
  }
  gate.addEventListener("cancel", (e) => e.preventDefault());
  by("rotateNow").onclick = landscape;
  if (mobile) {
    // Installed apps can lock immediately. Browser tabs may require a tap.
    screen.orientation?.lock?.("landscape")?.catch(() => {});
    window.addEventListener(
      "pointerup",
      function activate() {
        if (window.landscapeBlocked && gate.open) return;
        window.removeEventListener("pointerup", activate, true);
        landscape();
      },
      true,
    );
    window.addEventListener("resize", sync);
    document.addEventListener("fullscreenchange", sync);
  }
  if (!direct) {
    film.hidden = false;
    video.defaultMuted = video.muted = false;
    const original = "/branding/intro.mp4";
    let hd =
      !mobile &&
      !navigator.connection?.saveData &&
      (navigator.deviceMemory || 8) >= 4;
    video.onended = finish;
    // Resume after a network stall without seeking past branding.
    video.oncanplay = sync;
    video.onerror = () => {
      if (ended) return;
      if (!hd) return finish();
      hd = false;
      video.src = original;
      sync();
    };
    video.src = hd ? "/branding/intro-hd.mp4" : original;

    document.addEventListener("visibilitychange", sync);
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (window.landscapeBlocked) {
        e.stopImmediatePropagation();
        return;
      }
      if (!ended) {
        e.stopImmediatePropagation();
        if (["Space", "Escape", "Enter"].includes(e.code)) {
          e.preventDefault();
        }
      }
    },
    true,
  );
  sync();
})();
