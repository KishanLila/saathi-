import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadSettings } from "./lib/settings";
import { applyTheme } from "./lib/theme";
import { applyLayoutClass } from "./lib/layout";
import "./index.css";
import "highlight.js/styles/github.css";

applyTheme(loadSettings());
applyLayoutClass();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
