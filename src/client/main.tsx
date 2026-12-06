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

sessionStorage.removeItem("clue-entry-reload"); // the app loaded; a later stale page may retry once again

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
