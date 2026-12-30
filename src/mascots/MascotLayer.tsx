import { useEffect, useMemo, useRef, useState } from "react";
import { onHelperEvent } from "../lib/events";
import { Avatar } from "./Avatar";
import { HELPERS, announceLine, helperById, type Helper, type HelperAction } from "./cast";

interface Roamer {
  id: string;
  x: number;
  dir: 1 | -1;
  mode: "walk" | "idle" | "peek";
  until: number;
}

export function MascotLayer({
  enabled,
  count,
  activeId,
  onPick,
  onAction,
}: {
  enabled: boolean;
  count: number;
  activeId: string;
  onPick: (id: string) => void;
  onAction: (helper: Helper, action: HelperAction) => void;
}) {
  const helpers = useMemo(() => HELPERS.slice(0, Math.max(1, Math.min(6, count))), [count]);
  const [menu, setMenu] = useState<Helper | null>(null);
  const [bubble, setBubble] = useState<{ id: string; text: string } | null>(null);
  const [reduced, setReduced] = useState(false);
  const [, tick] = useState(0);
  const roamers = useRef<Roamer[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    roamers.current = helpers.map((h, i) => ({
      id: h.id,
      x: 8 + i * 14,
      dir: i % 2 === 0 ? 1 : -1,
      mode: "walk",
      until: Date.now() + 2000 + i * 400,
    }));
  }, [helpers]);

  useEffect(() => {
    if (!enabled || reduced) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(40, now - last);
      last = now;
      const width = window.innerWidth;
      roamers.current = roamers.current.map((r) => {
        let next = { ...r };
        if (now > next.until) {
          const roll = Math.random();
          next.mode = roll < 0.55 ? "walk" : roll < 0.8 ? "idle" : "peek";
          next.dir = Math.random() > 0.5 ? 1 : -1;
          next.until = now + 1800 + Math.random() * 2800;
        }
        if (next.mode === "walk") {
          next.x += next.dir * dt * 0.035;
          if (next.x < 4) {
            next.x = 4;
            next.dir = 1;
          }
          if (next.x > width - 68) {
            next.x = width - 68;
            next.dir = -1;
          }
        }
        return next;
      });
      tick((n) => n + 1);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [enabled, reduced]);

  useEffect(() => {
    return onHelperEvent((event) => {
      const helper = helperById(activeId);
      setBubble({ id: helper.id, text: announceLine(helper, event.title, event.ok !== false) });
      window.setTimeout(() => setBubble(null), 4200);
    });
  }, [activeId]);

  if (!enabled) return null;

  return (
    <div className={`mascot-layer ${reduced ? "reduced" : ""}`} aria-hidden={false}>
      {helpers.map((helper, index) => {
        const roamer = roamers.current.find((r) => r.id === helper.id);
        const x = reduced ? 12 + index * 56 : roamer?.x ?? 12 + index * 56;
        const walking = !reduced && roamer?.mode === "walk";
        return (
          <button
            key={helper.id}
            className={`mascot ${helper.id === activeId ? "active" : ""} ${roamer?.mode || "idle"}`}
            style={{ transform: `translateX(${x}px) scaleX(${roamer?.dir === -1 ? -1 : 1})` }}
            onClick={() => setMenu(helper)}
            aria-label={`${helper.name}, ${helper.personality}`}
          >
            <Avatar helper={helper} size={52} walking={walking} />
            {bubble?.id === helper.id && <span className="speech">{bubble.text}</span>}
            {helper.id === activeId && <span className="active-dot" />}
          </button>
        );
      })}
      {menu && (
        <div className="mascot-menu" role="dialog" aria-label={`${menu.name} actions`}>
          <div className="mascot-menu-head">
            <Avatar helper={menu} size={40} />
            <div>
              <strong>{menu.name}</strong>
              <p>{menu.personality}</p>
            </div>
            <button className="icon-btn" onClick={() => setMenu(null)} aria-label="Close">
              ×
            </button>
          </div>
          <div className="switcher compact">
            {HELPERS.map((helper) => (
              <button
                key={helper.id}
                className={helper.id === activeId ? "on" : ""}
                onClick={() => {
                  onPick(helper.id);
                  setMenu(helper);
                }}
                title={`Make ${helper.name} the active assistant`}
              >
                <Avatar helper={helper} size={28} />
              </button>
            ))}
          </div>
          <button
            className="primary"
            onClick={() => {
              onPick(menu.id);
              onAction(menu, { id: "lead", label: `Chat with ${menu.name}`, prompt: "" });
              setMenu(null);
            }}
          >
            Make {menu.name} the active assistant
          </button>
          {menu.actions.map((action) => (
            <button
              key={action.id}
              onClick={() => {
                onPick(menu.id);
                onAction(menu, action);
                setMenu(null);
              }}
            >
              {action.label}
            </button>
          ))}
          <button
            onClick={() => {
              onPick(menu.id);
              onAction(menu, { id: "screen", label: "Screen helper", navigate: "#/screen" });
              setMenu(null);
            }}
          >
            Screen helper
          </button>
          <p className="hint">Every helper can do every task. Suggestions are only shortcuts.</p>
        </div>
      )}
    </div>
  );
}
