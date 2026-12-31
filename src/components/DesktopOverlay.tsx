import { useEffect, useState } from "react";
import { setClickThrough } from "../lib/desktop";
import { loadSettings } from "../lib/settings";
import { MascotLayer } from "../mascots/MascotLayer";
import { OverlayChat } from "./OverlayChat";
import type { Helper, HelperAction } from "../mascots/cast";
import type { AppSettings } from "../types";

export function DesktopOverlay({
  enabled,
  count,
  activeId,
  lite,
  onPick,
  onAction,
  settings,
}: {
  enabled: boolean;
  count: number;
  activeId: string;
  lite?: boolean;
  onPick: (id: string) => void;
  onAction: (helper: Helper, action: HelperAction) => void;
  settings?: AppSettings;
}) {
  const [panel, setPanel] = useState(false);
  useEffect(() => {
    if (panel) void setClickThrough(false);
  }, [panel]);

  useEffect(() => {
    document.documentElement.classList.add("desktop-overlay");
    void setClickThrough(true);
    const onMove = (event: MouseEvent) => {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const over = Boolean(hit?.closest(".mascot, .mascot-menu, .overlay-chat, .mascot-close"));
      void setClickThrough(!over);
    };
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.documentElement.classList.remove("desktop-overlay");
    };
  }, []);

  return (
    <>
      <MascotLayer
        enabled={enabled}
        count={count}
        activeId={activeId}
        lite={lite}
        onPick={onPick}
        onAction={(helper, action) => {
          if (action.id === "chat" || action.label === "Quick chat") setPanel(true);
          else onAction(helper, action);
        }}
      />
      {panel && (
        <div className="desktop-overlay-panel">
          <OverlayChat settings={settings || loadSettings()} />
          <button onClick={() => setPanel(false)}>Close</button>
        </div>
      )}
    </>
  );
}
