import { useEffect, useMemo, useRef, useState } from "react";
import { onHelperEvent } from "../lib/events";
import { loadSettings, saveSettings } from "../lib/settings";
import { Avatar } from "./Avatar";
import { HELPERS, announceLine, helperById, type CharacterMood, type Helper, type HelperAction } from "./cast";
import { doneExpression, expressionFor, greetExpression, isNightInIndia } from "./expressions";
import { watchPerformancePause } from "./perf";
import { onCharacterPresence } from "./presence";

interface Roamer {
  id: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  dir: 1 | -1;
  mood: CharacterMood;
  until: number;
}

const HIDE_KEY = "saathi.character.hideUntil.v1";
const HIDE_OPEN_KEY = "saathi.character.hideUntilOpen.v1";

export function clearHideUntilOpen(): void {
  localStorage.removeItem(HIDE_OPEN_KEY);
}

function hiddenNow(): boolean {
  if (localStorage.getItem(HIDE_OPEN_KEY) === "1") return true;
  const until = Number(localStorage.getItem(HIDE_KEY) || 0);
  return until > Date.now();
}

function overlayBridge() {
  return (window as Window & {
    SaathiOverlay?: {
      setMenuOpen: (open: boolean) => void;
      place?: (x: number, y: number, size: number) => void;
      setDragging?: (dragging: boolean) => void;
      hideHelpers?: () => void;
      openChat?: () => void;
    };
  }).SaathiOverlay;
}

function snap(x: number, y: number, size: number): { x: number; y: number } {
  const maxX = Math.max(8, window.innerWidth - size - 8);
  const maxY = Math.max(8, window.innerHeight - size - 8);
  const cx = Math.min(maxX, Math.max(8, x));
  const cy = Math.min(maxY, Math.max(8, y));
  const left = cx;
  const right = maxX - cx;
  return { x: left < right ? 8 : maxX, y: cy };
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
  lite?: boolean;
  onPick: (id: string) => void;
  onAction: (helper: Helper, action: HelperAction) => void;
}) {
  const settings = loadSettings();
  const size = settings.characterSize || 60;
  const helpers = useMemo(() => {
    const active = helperById(activeId);
    if (!settings.roamOthers) return [active];
    const rest = HELPERS.filter((helper) => helper.id !== active.id).slice(0, Math.max(0, count - 1));
    return [active, ...rest];
  }, [activeId, count, settings.roamOthers]);
  const [menu, setMenu] = useState<Helper | null>(null);
  const [bubble, setBubble] = useState<{ id: string; text: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(() => hiddenNow());
  const [dragging, setDragging] = useState(false);
  const [overClose, setOverClose] = useState(false);
  const [hopId, setHopId] = useState("");
  const [cue, setCue] = useState("");
  const [, tick] = useState(0);
  const roamers = useRef<Roamer[]>([]);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean; held: boolean; timer: number } | null>(null);
  const reactUntil = useRef(0);
  const reactMood = useRef<CharacterMood>("happy");
  const lastActive = useRef(Date.now());
  const androidStage = document.documentElement.classList.contains("android-characters");

  useEffect(() => watchPerformancePause(setPaused), []);

  useEffect(() => {
    const startX = settings.characterX >= 0 ? settings.characterX : window.innerWidth - size - 16;
    const startY = settings.characterY >= 0 ? settings.characterY : window.innerHeight - size - 96;
    roamers.current = helpers.map((helper, index) => ({
      id: helper.id,
      x: startX - index * (size + 8),
      y: startY,
      homeX: startX - index * (size + 8),
      homeY: startY,
      dir: 1,
      mood: "idle",
      until: Date.now() + 1200,
    }));
    if (androidStage) overlayBridge()?.place?.(startX, startY, size);
  }, [helpers, size, androidStage, settings.characterX, settings.characterY]);

  useEffect(() => {
    if (!enabled || paused || hidden || dragging) return;
    let frame = 0;
    const loop = (now: number) => {
      const stay = loadSettings().characterStay || !loadSettings().characterRoam;
      roamers.current = roamers.current.map((roamer) => {
        const next = { ...roamer };
        if (now < reactUntil.current) {
          next.mood = reactMood.current;
          return next;
        }
        if (stay) {
          next.mood = Date.now() - lastActive.current > 45000 || isNightInIndia() ? "sleep" : "idle";
          next.x = next.homeX;
          next.y = next.homeY;
          return next;
        }
        if (now > next.until) {
          next.mood = Math.random() > 0.45 ? "walk" : "idle";
          next.dir = Math.random() > 0.5 ? 1 : -1;
          next.until = now + 1400 + Math.random() * 1800;
        }
        if (next.mood === "walk") {
          next.x += next.dir * 0.6;
          next.y += Math.sin(now / 400) * 0.15;
        }
        const minX = Math.max(8, next.homeX - 46);
        const maxX = Math.min(window.innerWidth - size - 8, next.homeX + 46);
        const minY = Math.max(8, next.homeY - 28);
        const maxY = Math.min(window.innerHeight - size - 8, next.homeY + 28);
        if (next.x < minX) { next.x = minX; next.dir = 1; }
        if (next.x > maxX) { next.x = maxX; next.dir = -1; }
        next.y = Math.min(maxY, Math.max(minY, next.y));
        return next;
      });
      const lead = roamers.current[0];
      if (androidStage && lead) overlayBridge()?.place?.(lead.x, lead.y, size);
      tick((n) => n + 1);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [enabled, paused, hidden, dragging, size, androidStage]);

  useEffect(() => {
    const react = (title: string, ok = true) => {
      const helper = helperById(activeId);
      reactMood.current = ok ? "happy" : "sad";
      reactUntil.current = Date.now() + 2400;
      setCue(ok ? doneExpression(helper.id) : "sad");
      setBubble({ id: helper.id, text: announceLine(helper, title, ok) });
      window.setTimeout(() => {
        setBubble(null);
        setCue("");
      }, 4200);
    };
    const stop = onHelperEvent((event) => react(event.title, event.ok !== false));
    const onOverlay = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) react(String(detail), true);
    };
    const onHide = () => setHidden(hiddenNow());
    const stopPresence = onCharacterPresence((state) => {
      lastActive.current = Date.now();
      if (state.cue) setCue(state.cue);
      else if (state.mood && state.mood !== "idle") {
        reactMood.current = state.mood as CharacterMood;
        reactUntil.current = Date.now() + 1600;
      }
    });
    window.addEventListener("saathi-overlay-event", onOverlay);
    window.addEventListener("saathi-character-hide", onHide);
    return () => {
      stop();
      stopPresence();
      window.removeEventListener("saathi-overlay-event", onOverlay);
      window.removeEventListener("saathi-character-hide", onHide);
    };
  }, [activeId]);

  useEffect(() => {
    overlayBridge()?.setMenuOpen(Boolean(menu) || dragging);
  }, [menu, dragging]);

  function persistPlace(x: number, y: number) {
    const current = loadSettings();
    saveSettings({ ...current, characterX: x, characterY: y });
  }

  function hideFor(ms: number | "open") {
    if (ms === "open") localStorage.setItem(HIDE_OPEN_KEY, "1");
    else localStorage.setItem(HIDE_KEY, String(Date.now() + ms));
    setHidden(true);
    setMenu(null);
    overlayBridge()?.hideHelpers?.();
  }

  if (!enabled || hidden) return null;

  return (
    <div className={`mascot-layer roam lite ${paused ? "paused" : ""}`}>
      {helpers.map((helper, index) => {
        const roamer = roamers.current.find((item) => item.id === helper.id);
        const x = roamer?.x ?? 12;
        const y = roamer?.y ?? 12;
        const mood = roamer?.mood || "idle";
        const expression = helper.id === helperById(activeId).id && cue
          ? cue
          : expressionFor(helper.id, mood);
        return (
          <button
            key={helper.id}
            className={`mascot ${helper.id === activeId ? "active" : ""} ${dragging ? "dragging" : ""}`}
            style={{ left: androidStage ? 0 : x, top: androidStage ? 0 : y, width: size, height: size }}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu(helper);
            }}
            onPointerDown={(event) => {
              lastActive.current = Date.now();
              const current = roamers.current.find((item) => item.id === helper.id);
              if (!current) return;
              (event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
              const timer = window.setTimeout(() => {
                if (drag.current?.id === helper.id) drag.current.held = true;
                setMenu(helper);
              }, 550);
              const px = androidStage ? event.screenX : event.clientX;
              const py = androidStage ? event.screenY : event.clientY;
              drag.current = { id: helper.id, dx: px - current.x, dy: py - current.y, moved: false, held: false, timer };
            }}
            onPointerMove={(event) => {
              const state = drag.current;
              if (!state || state.id !== helper.id) return;
              const roamerNow = roamers.current.find((item) => item.id === helper.id);
              if (!roamerNow) return;
              const nx = (androidStage ? event.screenX : event.clientX) - state.dx;
              const ny = (androidStage ? event.screenY : event.clientY) - state.dy;
              if (Math.abs(nx - roamerNow.x) + Math.abs(ny - roamerNow.y) > 6) {
                state.moved = true;
                window.clearTimeout(state.timer);
                setDragging(true);
                overlayBridge()?.setDragging?.(true);
              }
              roamerNow.x = nx;
              roamerNow.y = ny;
              const closeY = window.innerHeight - 92;
              setOverClose(ny > closeY - 20 && Math.abs(nx + size / 2 - window.innerWidth / 2) < 56);
              if (androidStage) overlayBridge()?.place?.(nx, ny, size);
              tick((n) => n + 1);
            }}
            onPointerUp={() => {
              const state = drag.current;
              drag.current = null;
              if (state) window.clearTimeout(state.timer);
              const roamerNow = roamers.current.find((item) => item.id === helper.id);
              setDragging(false);
              overlayBridge()?.setDragging?.(false);
              if (!state || !roamerNow) return;
              if (state.held) return;
              if (!state.moved) {
                setHopId(helper.id);
                setCue(greetExpression(helper.id));
                window.setTimeout(() => {
                  setHopId("");
                  setCue("");
                }, 900);
                onPick(helper.id);
                if (androidStage && overlayBridge()?.openChat) overlayBridge()?.openChat?.();
                else onAction(helper, { id: "chat", label: "Quick chat", navigate: "#/chat" });
                return;
              }
              if (overClose) {
                hideFor("open");
                setOverClose(false);
                return;
              }
              const placed = snap(roamerNow.x, roamerNow.y, size);
              roamerNow.x = placed.x;
              roamerNow.y = placed.y;
              roamerNow.homeX = placed.x;
              roamerNow.homeY = placed.y;
              if (index === 0) persistPlace(placed.x, placed.y);
              if (androidStage) overlayBridge()?.place?.(placed.x, placed.y, size);
              setOverClose(false);
              tick((n) => n + 1);
            }}
            aria-label={`${helper.name}, ${helper.personality}`}
          >
            <Avatar
              helper={helper}
              size={Math.max(28, size - 4)}
              walking={mood === "walk"}
              mood={mood}
              expression={expression}
              facing={roamer?.dir || 1}
              dragging={dragging}
              hop={hopId === helper.id}
            />
            {bubble?.id === helper.id && <span className="speech">{bubble.text}</span>}
          </button>
        );
      })}
      {dragging && <div className={`mascot-close ${overClose ? "hot" : ""}`} aria-hidden="true">×</div>}
      {menu && (
        <div className="mascot-menu" role="dialog" aria-label={`${menu.name} actions`}>
          <div className="mascot-menu-head">
            <Avatar helper={menu} size={36} mood="wave" expression={greetExpression(menu.id)} />
            <div>
              <strong>{menu.name}</strong>
              <p>{menu.personality}</p>
            </div>
            <button className="icon-btn" onClick={() => setMenu(null)} aria-label="Close">×</button>
          </div>
          <p className="hint">Switch character</p>
          <div className="switcher compact">
            {HELPERS.map((helper) => (
              <button key={helper.id} className={helper.id === activeId ? "on" : ""} onClick={() => {
                onPick(helper.id);
                setMenu(helper);
              }}>
                <Avatar helper={helper} size={28} />
              </button>
            ))}
          </div>
          <button className="primary" onClick={() => {
            onPick(menu.id);
            onAction(menu, { id: "chat", label: "Quick chat", prompt: "" });
            setMenu(null);
          }}>Quick chat</button>
          <button onClick={() => hideFor(60 * 60 * 1000)}>Hide for 1 hour</button>
          <button onClick={() => hideFor("open")}>Hide until I open the app</button>
          <button onClick={() => {
            const current = loadSettings();
            saveSettings({ ...current, helpersEnabled: false });
            window.dispatchEvent(new Event("saathi-settings"));
            setMenu(null);
          }}>Turn off roaming</button>
          <button onClick={() => {
            const current = loadSettings();
            saveSettings({ ...current, characterStay: !current.characterStay });
            setMenu(null);
          }}>{loadSettings().characterStay ? "Allow roaming" : "Stay still"}</button>
        </div>
      )}
    </div>
  );
}
