import { useEffect } from "react";
import { setClickThrough } from "../lib/desktop";
import { MascotLayer } from "../mascots/MascotLayer";
import type { Helper, HelperAction } from "../mascots/cast";

export function DesktopOverlay({
  enabled,
  count,
  activeId,
  lite,
  onPick,
  onAction,
}: {
  enabled: boolean;
  count: number;
  activeId: string;
  lite?: boolean;
  onPick: (id: string) => void;
  onAction: (helper: Helper, action: HelperAction) => void;
}) {
  useEffect(() => {
    document.documentElement.classList.add("desktop-overlay");
    void setClickThrough(true);
    const onMove = (event: MouseEvent) => {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const over = Boolean(hit?.closest(".mascot, .mascot-menu"));
      void setClickThrough(!over);
    };
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.documentElement.classList.remove("desktop-overlay");
    };
  }, []);

  return (
    <MascotLayer enabled={enabled} count={count} activeId={activeId} lite={lite} onPick={onPick} onAction={onAction} />
  );
}
