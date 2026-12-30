import type { AppSettings } from "../types";

export const THEMES = ["system", "dark", "light", "amoled", "midnight", "sunset", "forest"] as const;
export type ThemeId = (typeof THEMES)[number];

export function applyTheme(settings: AppSettings): void {
  const root = document.documentElement;
  const chosen = settings.theme === "system"
    ? window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark"
    : settings.theme;
  root.dataset.theme = chosen;
  const accent = settings.accentMode === "black" ? (chosen === "light" || chosen === "sunset" ? "#1a1a1a" : "#d8d8d8") : settings.accent || "#e8b86d";
  root.style.setProperty("--gold", accent);
  root.style.colorScheme = chosen === "light" || chosen === "sunset" ? "light" : "dark";
}
