import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./table/table.css";
import "./table/phone-theme.css";

// A page opened before a deploy asks for old chunk files that no longer exist and goes blank.
// Reload once to pick up the new build (guarded so a real outage can't loop).
window.addEventListener("vite:preloadError", (event) => {
  const key = "clue-chunk-reload";
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last < 30_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

// Item 162: a device that keeps the game open (the iPad, the iOS app) never reloads by itself, so it kept running an
// old build after a fix went out. Check for a new build every minute and on return to the app; reload once the
// screen has been left alone for a few seconds. Game state lives on the server, so a reload loses nothing.
const currentBuild = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.src.split("/assets/")[1];
let lastTouch = Date.now();
let newBuild = false;
["pointerdown", "keydown", "touchstart"].forEach((type) => window.addEventListener(type, () => { lastTouch = Date.now(); }, { passive: true }));
async function checkForUpdate() {
  if (!currentBuild || newBuild) return;
  try {
    const html = await (await fetch("/", { cache: "no-store" })).text();
    const latest = /\/assets\/(index-[\w-]+\.js)/.exec(html)?.[1];
    if (latest && latest !== currentBuild) newBuild = true;
  } catch { /* offline: try later */ }
}
function reloadIfIdle() {
  if (newBuild && Date.now() - lastTouch > 8_000 && !document.querySelector(".table-dock-card-dragging")) window.location.reload();
}
window.setInterval(() => { void checkForUpdate().then(reloadIfIdle); }, 60_000);
window.setInterval(reloadIfIdle, 5_000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { lastTouch = 0; void checkForUpdate().then(reloadIfIdle); }
});

sessionStorage.removeItem("clue-entry-reload"); // the app loaded; a later stale page may retry once again

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
