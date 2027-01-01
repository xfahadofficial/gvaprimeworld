// Independent of vehicle lifetimes: switching seats never restarts a song.
const style = document.createElement("link");
style.rel = "stylesheet";
style.href = "/music.css";
document.head.append(style);
const root = document.createElement("div");
root.id = "worldMusic";
root.innerHTML = `
<button class="reveal" aria-controls="primePlaylist" aria-expanded="false" title="Playlist (M)">♫ Music</button>
<section id="primePlaylist" hidden aria-label="Music player">
  <strong>PRIME RADIO</strong><output aria-live="polite"></output>
  <div class="buttons">
    <button title="Previous track ([)" aria-label="Previous track">◀◀</button>
    <button title="Play or pause (/)">Play</button>
    <button title="Next track (])" aria-label="Next track">▶▶</button>
  </div>
  <label>Volume <input type="range" min="0" max="100"></label>
  <select aria-label="Playlist"></select>
  <div class="tracks"></div>
  <nav class="spotifyLinks" aria-label="Spotify">
    <a href="spotify:collection:playlists">Open Spotify app ↗</a>
  </nav><small class="spotifyHint" hidden>Spotify app required. Local tracks work offline.</small>
  <small>Drop music in audio/ · Folders become stations</small>
</section>`;
document.body.append(root);
const find = (selector) => root.querySelector(selector);
const panel = find("section"),
  toggle = find(".reveal"),
  title = find("output"),
  volume = find("input"),
  station = find("select"),
  tracks = find(".tracks");
const [prev, play, next] = root.querySelectorAll(".buttons button");
const player = new Audio();
player.preload = "none";
const theme = {
  name: "Midnight Boulevard",
  station: "Prime World",
  url: "/audio/Midnight_Boulevard.mp3",
};
let library = [theme],
  current = theme,
  scanning = false;
volume.value = localStorage.getItem("prime.music") ?? 42;
player.volume = Number(volume.value) / 100;
volume.oninput = () => {
  player.volume = Number(volume.value) / 100;
  localStorage.setItem("prime.music", volume.value);
};
function queue() {
  return library.filter(
    (song) => !station.value || song.station === station.value,
  );
}
function status() {
  title.textContent = current.name;
  toggle.textContent = player.paused ? "♫ Music" : "♫ On air";
  toggle.classList.toggle("onAir", !player.paused);
  play.dataset.action = player.paused ? "play" : "pause";
  play.setAttribute("aria-label", player.paused ? "Play" : "Pause");
  play.textContent = "";
  for (const b of tracks.children)
    b.setAttribute("aria-pressed", b.dataset.url === current.url);
}
function render() {
  const selected = station.value;
  station.replaceChildren(
    new Option("All tracks", ""),
    ...Array.from(
      new Set(library.map((s) => s.station)),
      (s) => new Option(s, s),
    ),
  );
  if (library.some((s) => s.station === selected)) station.value = selected;
  tracks.replaceChildren(
    ...queue().map((song) => {
      const b = document.createElement("button");
      b.textContent = song.name;
      b.dataset.url = song.url;
      b.onclick = () => start(song, true);
      return b;
    }),
  );
  status();
}
async function refresh() {
  if (scanning || document.hidden) return;
  scanning = true;
  try {
    const response = await fetch("/api/music", { cache: "no-store" });
    if (!response.ok) return;
    const fresh = await response.json();
    if (
      !Array.isArray(fresh) ||
      JSON.stringify(library) === JSON.stringify(fresh)
    )
      return;
    library = fresh;
    // Preserve current playback if the library changes underneath it.
    if (!player.src && library.length)
      current = library.find((s) => s.url === current.url) || library[0];
    render();
  } catch {
    /* The bundled theme remains playable offline. */
  } finally {
    scanning = false;
  }
}
function start(song, restart = false) {
  if (!song) return;
  current = song;
  if (!player.src || player.dataset.url !== song.url || player.error) {
    player.dataset.url = song.url;
    player.src = song.url + (song.version ? "?v=" + song.version : "");
  } else if (restart) player.currentTime = 0;
  player.play().catch((e) => {
    if (e.name === "AbortError") return;
    status();
    title.textContent =
      e.name === "NotAllowedError"
        ? "Tap Play to start"
        : "Cannot play this file · Select another";
    show(true);
  });
}
function step(d) {
  const songs = queue();
  if (!songs.length) return;
  const i = songs.findIndex((s) => s.url === current.url);
  start(
    songs[
      i < 0
        ? d > 0
          ? 0
          : songs.length - 1
        : (i + d + songs.length) % songs.length
    ],
    true,
  );
}
function show(open) {
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  if (open) refresh();
}
function pauseOrPlay() {
  if (!player.paused) player.pause();
  else start(queue().find((s) => s.url === current.url) || queue()[0]);
}
player.onplaying = player.onpause = status;
player.onended = () => step(1);
prev.onclick = () => step(-1);
next.onclick = () => step(1);
play.onclick = pauseOrPlay;
station.onchange = render;
toggle.onclick = () => show(panel.hidden);
window.addEventListener(
  "keydown",
  (e) => {
    if (
      !window.ready ||
      e.repeat ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.matches?.("input,textarea,select,[contenteditable]") ||
      !root.getClientRects().length
    )
      return;
    const action = {
      Slash: pauseOrPlay,
      BracketLeft: () => step(-1),
      BracketRight: () => step(1),
      KeyM: e.shiftKey ? undefined : () => show(panel.hidden),
      Semicolon: () => show(panel.hidden),
    }[e.code];
    if (action) {
      e.preventDefault();
      e.stopImmediatePropagation();
      action();
    }
  },
  true,
);
root.addEventListener("click", (e) => {
  if (e.target.tagName === "BUTTON") e.target.blur();
});
document.addEventListener("pointerdown", (e) => {
  if (!panel.hidden && !root.contains(e.target)) show(false);
});
document.addEventListener("visibilitychange", refresh);
render();
refresh();
setInterval(refresh, 8000);

window.addEventListener(
  "primeStart",
  () => {
    if (!window.themeOn) return;
    const begin = () => {
      if (!window.themeOn) return;
      current = theme;
      player.dataset.url = theme.url;
      player.src = theme.url;
      player.play().catch((err) => {
        if (err.name === "NotAllowedError") {
          const retry = () => {
            window.removeEventListener("pointerdown", retry, true);
            window.removeEventListener("keydown", retry, true);
            begin();
          };
          window.addEventListener("pointerdown", retry, true);
          window.addEventListener("keydown", retry, true);
        }
      });
    };
    begin();
  },
  { once: true },
);

find(".spotifyLinks").addEventListener("click", (e) => {
  if (!e.target.closest("a")) return;
  if (window.chrome?.webview && location.hostname === "primeworld.example") {
    e.preventDefault();
    window.chrome.webview.postMessage("spotify-library");
  }
  find(".spotifyHint").hidden = false;
  // Leave playback alone if no Spotify handler accepts the link.
  const pause = () => player.pause();
  window.addEventListener("blur", pause, { once: true });
  setTimeout(() => window.removeEventListener("blur", pause), 3500);
});
