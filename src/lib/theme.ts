import type { AppSettings } from "../types";

export const THEMES = ["system", "pastel", "dark", "light", "amoled", "midnight", "sunset", "forest"] as const;
export type ThemeId = (typeof THEMES)[number];

export function applyTheme(settings: AppSettings): void {
  const root = document.documentElement;
  const chosen = settings.theme === "system"
    ? window.matchMedia("(prefers-color-scheme: light)").matches
      ? "pastel"
      : "dark"
    : settings.theme;
  root.dataset.theme = chosen;
  const light = chosen === "light" || chosen === "sunset" || chosen === "pastel";
  const accent = chosen === "pastel"
    ? (settings.accentMode === "black" ? "#1a1a1a" : "#0f5f78")
    : settings.accentMode === "black"
      ? (light ? "#1a1a1a" : "#f2f2f2")
      : settings.accent || "#e8b86d";
  root.style.setProperty("--gold", accent);
  root.style.setProperty("--accent", accent);
  root.style.colorScheme = light ? "light" : "dark";
}
