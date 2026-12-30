import { loadSettings } from "./settings";

export function tapFeedback(): void {
  if (!loadSettings().haptics) return;
  try {
    navigator.vibrate?.(12);
  } catch {
    /* haptics are optional */
  }
}

export function installTapFeedback(): () => void {
  const onPointer = (event: PointerEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target?.closest("button, a, .settings-row, .pill-switch, .phone-chat, input, textarea, select")) return;
    tapFeedback();
  };
  window.addEventListener("pointerup", onPointer);
  return () => window.removeEventListener("pointerup", onPointer);
}
