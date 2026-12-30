import { useEffect, useState } from "react";
import { helperById } from "./cast";
import { expressionFor } from "./expressions";
import { CharacterArt } from "./CharacterArt";
import type { CharacterMood, Helper } from "./cast";

export function Avatar({
  helper,
  size = 36,
  walking = false,
  mood,
  expression,
  facing = 1,
  dragging = false,
  hop = false,
}: {
  helper: Helper;
  size?: number;
  walking?: boolean;
  mood?: CharacterMood;
  lite?: boolean;
  expression?: string;
  facing?: 1 | -1;
  dragging?: boolean;
  hop?: boolean;
}) {
  const resolved = expression || expressionFor(helper.id, mood || (walking ? "walk" : "idle"));
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (resolved !== "idle" && resolved !== "soft" && resolved !== "curious" && resolved !== "alternateBlink") return;
    let timer = 0;
    const loop = () => {
      timer = window.setTimeout(() => {
        setBlink(true);
        window.setTimeout(() => setBlink(false), helper.id === "ullu" ? 280 : 140);
        loop();
      }, 2400 + Math.random() * 2200);
    };
    loop();
    return () => window.clearTimeout(timer);
  }, [helper.id, resolved]);

  return (
    <CharacterArt
      id={helper.id}
      size={size}
      expression={blink ? (helper.id === "ullu" ? "alternateBlink" : "blink") : resolved}
      facing={facing}
      dragging={dragging}
      hop={hop}
    />
  );
}

export function BotFace({
  name,
  avatar,
  characterId,
  size = 36,
  mood,
}: {
  name: string;
  avatar?: string;
  characterId?: string;
  size?: number;
  mood?: CharacterMood;
  lite?: boolean;
}) {
  if (avatar) return <img className={`bot-avatar ${mood || ""}`} src={avatar} alt={name} width={size} height={size} />;
  return <Avatar helper={helperById(characterId)} size={size} mood={mood} />;
}
