import { useEffect, useMemo, useRef, useState } from "react";
import { onHelperEvent } from "../lib/events";
import { loadSettings } from "../lib/settings";
import { Avatar } from "./Avatar";
import { HELPERS, announceLine, helperById, type CharacterMood, type Helper, type HelperAction } from "./cast";
import { liteCharacters, watchPerformancePause } from "./perf";
import { applyPose, createActor, createStage, playMood, resizeStage, screenToWorld, startFrameLoop, updateActor, type ActorPose } from "./runtime";

interface Roamer {
  id: string;
  x: number;
  y: number;
  dir: 1 | -1;
  lane: "floor" | "left" | "right";
  mood: CharacterMood;
  until: number;
}

function floorY() {
  const phone = document.documentElement.classList.contains("layout-phone");
  const overlay = document.documentElement.classList.contains("desktop-overlay") || document.documentElement.classList.contains("android-characters");
  if (overlay) return window.innerHeight - 28;
  return window.innerHeight - (phone ? 168 : 108);
}

function roamBounds() {
  const overlay = document.documentElement.classList.contains("desktop-overlay") || document.documentElement.classList.contains("android-characters");
  const desktop = document.documentElement.classList.contains("layout-desktop") && !overlay;
  const sidebar = desktop ? document.querySelector(".sidebar")?.getBoundingClientRect().width || 260 : 0;
  return { left: sidebar + 8, right: window.innerWidth - 84, floor: floorY() };
}

export function MascotLayer({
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
  const helpers = useMemo(() => HELPERS.slice(0, Math.max(1, Math.min(5, count))), [count]);
  const [glFailed, setGlFailed] = useState(false);
  const useLite = glFailed || (lite ?? liteCharacters(loadSettings().lite2d));
  const [menu, setMenu] = useState<Helper | null>(null);
  const [bubble, setBubble] = useState<{ id: string; text: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const [, tick] = useState(0);
  const roamers = useRef<Roamer[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reactUntil = useRef(0);
  const reactMood = useRef<CharacterMood>("happy");

  useEffect(() => watchPerformancePause(setPaused), []);

  useEffect(() => {
    const bounds = roamBounds();
    roamers.current = helpers.map((helper, index) => ({
      id: helper.id,
      x: bounds.left + 12 + index * (window.innerWidth < 700 ? 78 : 124),
      y: bounds.floor,
      dir: index % 2 === 0 ? 1 : -1,
      lane: "floor",
      mood: "walk",
      until: Date.now() + 2000 + index * 400,
    }));
  }, [helpers]);

  useEffect(() => {
    if (!enabled || paused) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(40, now - last);
      last = now;
      const height = window.innerHeight;
      const bounds = roamBounds();
      const floor = bounds.floor;
      const reacting = now < reactUntil.current;
      roamers.current = roamers.current.map((roamer) => {
        const next = { ...roamer };
        if (reacting) {
          next.mood = reactMood.current;
          return next;
        }
        if (now > next.until) {
          const roll = Math.random();
          if (roll < 0.18) {
            next.lane = next.lane === "floor" ? (Math.random() > 0.5 ? "left" : "right") : "floor";
          }
          next.mood = roll < 0.5 ? "walk" : roll < 0.68 ? "run" : roll < 0.82 ? "idle" : roll < 0.92 ? "wave" : "sleep";
          next.dir = Math.random() > 0.5 ? 1 : -1;
          next.until = now + 1800 + Math.random() * 2800;
        }
        if (next.lane === "floor") {
          next.y = floor;
          if (next.mood === "walk" || next.mood === "run") {
            next.x += next.dir * dt * (next.mood === "run" ? 0.07 : 0.038);
          }
          if (next.x < bounds.left) {
            next.x = bounds.left;
            next.dir = 1;
            next.lane = "left";
          }
          if (next.x > bounds.right) {
            next.x = bounds.right;
            next.dir = -1;
            next.lane = "right";
          }
        } else {
          next.x = next.lane === "left" ? bounds.left : bounds.right;
          if (next.mood === "walk" || next.mood === "run") {
            next.y += next.dir * dt * (next.mood === "run" ? 0.06 : 0.032);
          }
          if (next.y < 72) {
            next.y = 72;
            next.dir = 1;
          }
          if (next.y > floor) {
            next.y = floor;
            next.lane = "floor";
            next.dir = next.x < 40 ? 1 : -1;
          }
        }
        next.y = Math.min(floor, Math.max(72, next.y));
        void height;
        return next;
      });
      const floorWalkers = roamers.current.filter((item) => item.lane === "floor").sort((a, b) => a.x - b.x);
      const minGap = window.innerWidth < 700 ? 72 : 112;
      for (let i = 1; i < floorWalkers.length; i++) {
        const gap = floorWalkers[i].x - floorWalkers[i - 1].x;
        if (gap < minGap) {
          const push = (minGap - gap) / 2;
          floorWalkers[i - 1].x = Math.max(bounds.left, floorWalkers[i - 1].x - push);
          floorWalkers[i].x = Math.min(bounds.right, floorWalkers[i].x + push);
        }
      }
      tick((n) => n + 1);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [enabled, paused]);

  useEffect(() => {
    const react = (title: string, ok = true) => {
      const helper = helperById(activeId);
      reactMood.current = ok ? "happy" : "think";
      reactUntil.current = Date.now() + 2400;
      setBubble({ id: helper.id, text: announceLine(helper, title, ok) });
      window.setTimeout(() => setBubble(null), 4200);
    };
    const stop = onHelperEvent((event) => react(event.title, event.ok !== false));
    const onOverlay = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) react(String(detail), true);
    };
    window.addEventListener("saathi-overlay-event", onOverlay);
    return () => {
      stop();
      window.removeEventListener("saathi-overlay-event", onOverlay);
    };
  }, [activeId]);

  useEffect(() => {
    const bridge = (window as Window & { SaathiOverlay?: { setMenuOpen: (open: boolean) => void } }).SaathiOverlay;
    bridge?.setMenuOpen(Boolean(menu));
  }, [menu]);

  useEffect(() => {
    if (!enabled || useLite) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stop = () => {};
    let cancelled = false;
    let renderer: { dispose: () => void } | null = null;
    const onLost = (event: Event) => {
      event.preventDefault();
      if (!cancelled) setGlFailed(true);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    void (async () => {
      try {
        const stage = await createStage(canvas, true);
        renderer = stage.renderer;
        const actors = await Promise.all(helpers.map((helper) => createActor(helper.id)));
        if (cancelled) {
          stage.renderer.dispose();
          return;
        }
        actors.forEach((actor) => stage.scene.add(actor.root));
        stop = startFrameLoop((dt, time) => {
          if (paused || document.hidden) return;
          const width = canvas.clientWidth || window.innerWidth;
          const height = canvas.clientHeight || window.innerHeight;
          resizeStage(stage, width, height);
          actors.forEach((actor) => {
            const roamer = roamers.current.find((item) => item.id === actor.helper.id);
            if (!roamer) return;
            const mood = paused ? "sleep" : roamer.mood;
            playMood(actor, mood);
            const world = screenToWorld(width, height, roamer.x + 36, roamer.y);
            const pose: ActorPose = { id: actor.helper.id, x: world.x, y: world.y, dir: roamer.dir, mood };
            actor.root.scale.setScalar(window.innerWidth < 700 ? 40 : 58);
            applyPose(actor, pose, time);
            updateActor(actor, dt);
          });
          stage.renderer.render(stage.scene, stage.camera);
        });
      } catch {
        if (!cancelled) setGlFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      stop();
      renderer?.dispose();
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [enabled, useLite, helpers, paused]);

  if (!enabled) return null;

  return (
    <div className={`mascot-layer roam ${paused ? "paused" : ""} ${useLite ? "lite" : "solid"}`} aria-hidden={false}>
      {!useLite && <canvas ref={canvasRef} className="mascot-canvas" />}
      {helpers.map((helper, index) => {
        const roamer = roamers.current.find((item) => item.id === helper.id);
        const x = roamer?.x ?? 12 + index * 72;
        const y = roamer?.y ?? floorY();
        const walking = roamer?.mood === "walk" || roamer?.mood === "run";
        return (
          <button
            key={helper.id}
            className={`mascot ${helper.id === activeId ? "active" : ""} ${roamer?.mood || "idle"}`}
            style={{ left: x, top: Math.max(8, y - 84) }}
            onClick={() => {
              reactMood.current = "wave";
              reactUntil.current = Date.now() + 1400;
              setMenu(helper);
            }}
            aria-label={`${helper.name}, ${helper.personality}`}
          >
            {useLite && <Avatar helper={helper} size={52} walking={walking} mood={roamer?.mood} lite />}
            {bubble?.id === helper.id && <span className="speech">{bubble.text}</span>}
            {helper.id === activeId && <span className="active-dot" />}
          </button>
        );
      })}
      {menu && (
        <div className="mascot-menu" role="dialog" aria-label={`${menu.name} actions`}>
          <div className="mascot-menu-head">
            <Avatar helper={menu} size={40} mood="wave" lite={useLite} />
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
                <Avatar helper={helper} size={28} lite={useLite} />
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
