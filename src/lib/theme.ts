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
  root.style.setProperty("--gold", settings.accent || "#e8b86d");
  root.style.colorScheme = chosen === "light" || chosen === "sunset" ? "light" : "dark";
}
