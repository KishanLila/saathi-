import { useEffect, useRef, useState } from "react";
import { helperById } from "./cast";
import { loadSettings } from "../lib/settings";
import type { CharacterMood, Helper } from "./cast";
import { liteCharacters, watchPerformancePause } from "./perf";
import { applyPose, createActor, createStage, playMood, resizeStage, startFrameLoop, updateActor } from "./runtime";

export function Avatar({
  helper,
  size = 36,
  walking = false,
  mood,
  lite,
}: {
  helper: Helper;
  size?: number;
  walking?: boolean;
  mood?: CharacterMood;
  lite?: boolean;
}) {
  const useLite = lite ?? liteCharacters(loadSettings().lite2d);
  const resolved: CharacterMood = mood || (walking ? "walk" : "idle");
  if (useLite) return <LiteAvatar helper={helper} size={size} walking={walking || resolved === "walk" || resolved === "run"} mood={resolved} />;
  return <Portrait helper={helper} size={size} mood={resolved} />;
}

function Portrait({ helper, size, mood }: { helper: Helper; size: number; mood: CharacterMood }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stop = () => {};
    let paused = false;
    let visible = true;
    const unwatch = watchPerformancePause((value) => {
      paused = value;
    });
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
    });
    observer.observe(canvas);
    let cancelled = false;
    let renderer: { dispose: () => void } | null = null;
    const onLost = (event: Event) => {
      event.preventDefault();
      if (!cancelled) setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    void (async () => {
      try {
        const stage = await createStage(canvas, true, true);
        renderer = stage.renderer;
        const actor = await createActor(helper.id);
        if (cancelled) {
          stage.renderer.dispose();
          return;
        }
        stage.scene.add(actor.root);
        const fit = () => {
          const width = canvas.clientWidth || size;
          const height = canvas.clientHeight || size;
          resizeStage(stage, width, height);
          actor.root.scale.setScalar(Math.min(width, height) * 0.62);
        };
        fit();
        stop = startFrameLoop((dt, time) => {
          if (paused || !visible) return;
          fit();
          playMood(actor, paused ? "sleep" : moodRef.current);
          applyPose(actor, { id: helper.id, x: 0, y: -size * 0.46, dir: 1, mood: moodRef.current }, time);
          updateActor(actor, dt);
          stage.renderer.render(stage.scene, stage.camera);
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      stop();
      renderer?.dispose();
      canvas.removeEventListener("webglcontextlost", onLost);
      unwatch();
      observer.disconnect();
    };
  }, [helper.id, size]);

  if (failed) return <LiteAvatar helper={helper} size={size} walking={mood === "walk"} mood={mood} />;
  return <canvas ref={canvasRef} className={`avatar portrait ${mood}`} width={size} height={size} style={{ width: size, height: size }} aria-hidden="true" />;
}

export function BotFace({
  name,
  avatar,
  characterId,
  size = 36,
  mood,
  lite,
}: {
  name: string;
  avatar?: string;
  characterId?: string;
  size?: number;
  mood?: CharacterMood;
  lite?: boolean;
}) {
  if (avatar) return <img className={`bot-avatar ${mood || ""}`} src={avatar} alt={name} width={size} height={size} />;
  return <Avatar helper={helperById(characterId)} size={size} mood={mood} lite={lite ?? true} />;
}

function LiteAvatar({ helper, size, walking, mood }: { helper: Helper; size: number; walking: boolean; mood: CharacterMood }) {
  return (
    <svg className={`avatar ${walking ? "walking" : ""} mood-${mood}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="56" rx="16" ry="4" fill="rgba(0,0,0,.28)" />
      <g className="avatar-body">
        {helper.kind === "robot" && (
          <>
            <rect x="18" y="22" width="28" height="24" rx="4" fill={helper.color} />
            <rect x="22" y="10" width="20" height="14" rx="3" fill={helper.accent} />
            <circle cx="28" cy="17" r="2" fill="#1a1d22" />
            <circle cx="36" cy="17" r="2" fill="#1a1d22" />
          </>
        )}
        {helper.kind === "lion" && (
          <>
            <circle cx="32" cy="30" r="20" fill="#c9842a" />
            <circle cx="32" cy="32" r="13" fill={helper.color} />
            <circle cx="27" cy="30" r="2.2" fill="#1a1d22" />
            <circle cx="37" cy="30" r="2.2" fill="#1a1d22" />
          </>
        )}
        {helper.kind === "dog" && (
          <>
            <ellipse cx="32" cy="32" rx="18" ry="16" fill={helper.color} />
            <ellipse cx="16" cy="24" rx="6" ry="9" fill={helper.accent} />
            <ellipse cx="48" cy="24" rx="6" ry="9" fill={helper.accent} />
            <circle cx="26" cy="30" r="2.2" fill="#1a1d22" />
            <circle cx="38" cy="30" r="2.2" fill="#1a1d22" />
          </>
        )}
        {helper.kind === "cat" && (
          <>
            <circle cx="32" cy="32" r="16" fill={helper.color} />
            <path d="M18 24l4-12 8 8z" fill={helper.accent} />
            <path d="M46 24l-4-12-8 8z" fill={helper.accent} />
            <circle cx="26" cy="32" r="2.2" fill="#1a1d22" />
            <circle cx="38" cy="32" r="2.2" fill="#1a1d22" />
          </>
        )}
        {helper.kind === "bird" && (
          <>
            <ellipse cx="30" cy="32" rx="16" ry="12" fill={helper.color} />
            <circle cx="44" cy="26" r="8" fill={helper.accent} />
            <path d="M50 26l8 2-8 3z" fill="#f0c14a" />
            <circle cx="46" cy="24" r="1.6" fill="#1a1d22" />
          </>
        )}
      </g>
      <g className="avatar-legs">
        <rect x="24" y="48" width="5" height="8" rx="2" fill={helper.color} />
        <rect x="35" y="48" width="5" height="8" rx="2" fill={helper.color} />
      </g>
    </svg>
  );
}
