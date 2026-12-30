import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { loadSettings } from "./lib/settings";
import { clearHideUntilOpen } from "./mascots/MascotLayer";
import { applyTheme } from "./lib/theme";
import { applyLayoutClass } from "./lib/layout";
import { installTapFeedback } from "./lib/feedback";
import "./index.css";
import "highlight.js/styles/github.css";

clearHideUntilOpen();
applyTheme(loadSettings());
applyLayoutClass();
installTapFeedback();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
