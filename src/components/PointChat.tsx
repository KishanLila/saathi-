import { useRef, useState, type PointerEvent } from "react";
import { captureDesktopScreen, isDesktopApp } from "../lib/desktop";
import { captureScreen, isNativeApp } from "../lib/native";
import { runChat } from "../providers";
import type { AppSettings, ChatMessage } from "../types";
import { Markdown } from "./Markdown";

export function PointChat({ settings, onClose }: { settings: AppSettings; onClose?: () => void }) {
  const [shot, setShot] = useState("");
  const [source, setSource] = useState("Screen");
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [ask, setAsk] = useState("");
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState("Select something on the screen, then ask.");
  const imgRef = useRef<HTMLImageElement | null>(null);

  async function capture() {
    setStatus("Waiting for screen permission…");
    try {
      const dataUrl = isNativeApp() ? await captureScreen() : await captureDesktopScreen();
      setShot(dataUrl);
      setSource(isDesktopApp() ? "Windows app" : isNativeApp() ? "Android screen" : "Shared screen");
      setStatus("Drag a blue box around what you want to ask about.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  async function send() {
    const text = ask.trim();
    if (!text || !shot) return;
    setStatus("Asking…");
    const messages: ChatMessage[] = [{
      id: "point",
      role: "user",
      content: `From ${source}. The user selected a region${box ? ` at ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.w)}x${Math.round(box.h)}` : ""}. ${text}`,
      createdAt: Date.now(),
      images: [{ mimeType: "image/png", dataUrl: shot, name: "point-chat.png" }],
    }];
    try {
      const result = await runChat({
        settings,
        messages,
        system: `${settings.systemPrompt}\nAnswer about the selected screen region. Name the source app in the first line.`,
        handlers: { onText: (chunk) => setReply((prev) => prev + chunk) },
      });
      setReply(result.text || "");
      setStatus("");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="point-chat">
      <header className="point-chat-head">
        <strong>Point and Chat</strong>
        <span className="muted">{source}</span>
        {onClose && <button onClick={onClose}>Close</button>}
      </header>
      <p className="muted">{status}</p>
      {!shot && <button className="primary" onClick={() => void capture()}>Select on screen</button>}
      {shot && (
        <div
          className="point-stage"
          onPointerDown={(e) => {
            const p = point(e);
            setDrag(p);
            setBox({ x: p.x, y: p.y, w: 0, h: 0 });
          }}
          onPointerMove={(e) => {
            if (!drag) return;
            const p = point(e);
            setBox({ x: Math.min(drag.x, p.x), y: Math.min(drag.y, p.y), w: Math.abs(p.x - drag.x), h: Math.abs(p.y - drag.y) });
          }}
          onPointerUp={() => setDrag(null)}
        >
          <img ref={imgRef} src={shot} alt="Screen selection" />
          {box && box.w > 4 && <div className="point-box" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
        </div>
      )}
      <form className="composer-pill" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={`Ask ${settings.botName}`} rows={1} />
        <button className="round-btn send-in" type="submit" aria-label="Send">↑</button>
      </form>
      {reply && (
        <div className="point-reply">
          <p className="activity-row">From {source}</p>
          <Markdown text={reply} />
        </div>
      )}
    </div>
  );
}
