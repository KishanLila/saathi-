import type { CharacterMood, HelperId } from "./cast";

export const SHARED_STATES = ["idle", "blink", "happy", "talk", "listen", "think", "sad", "sleep"] as const;
export type SharedState = (typeof SHARED_STATES)[number];

export interface ExpressionDef {
  id: string;
  label: string;
  shared?: SharedState;
}

export const CHARACTER_EXPRESSIONS: Record<HelperId, ExpressionDef[]> = {
  raja: [
    { id: "idle", label: "Idle", shared: "idle" },
    { id: "blink", label: "Blink", shared: "blink" },
    { id: "happy", label: "Happy", shared: "happy" },
    { id: "talk", label: "Talking", shared: "talk" },
    { id: "listen", label: "Listening", shared: "listen" },
    { id: "think", label: "Thinking", shared: "think" },
    { id: "sad", label: "Sad", shared: "sad" },
    { id: "sleep", label: "Sleeping", shared: "sleep" },
    { id: "grin", label: "Bold grin" },
    { id: "wink", label: "Confident wink" },
    { id: "focus", label: "Ears-forward focus" },
    { id: "proud", label: "Proud bounce" },
    { id: "roar", label: "Happy roar" },
  ],
  gaju: [
    { id: "idle", label: "Idle", shared: "idle" },
    { id: "blink", label: "Blink", shared: "blink" },
    { id: "happy", label: "Happy", shared: "happy" },
    { id: "talk", label: "Talking", shared: "talk" },
    { id: "listen", label: "Listening", shared: "listen" },
    { id: "think", label: "Thinking", shared: "think" },
    { id: "sad", label: "Sad", shared: "sad" },
    { id: "sleep", label: "Sleeping", shared: "sleep" },
    { id: "soft", label: "Soft smile" },
    { id: "nod", label: "Slow nod" },
    { id: "trunkHappy", label: "Happy trunk" },
    { id: "trunkThink", label: "Thinking trunk" },
    { id: "ears", label: "Ear wave" },
  ],
  mira: [
    { id: "idle", label: "Idle", shared: "idle" },
    { id: "blink", label: "Blink", shared: "blink" },
    { id: "happy", label: "Happy", shared: "happy" },
    { id: "talk", label: "Talking", shared: "talk" },
    { id: "listen", label: "Listening", shared: "listen" },
    { id: "think", label: "Thinking", shared: "think" },
    { id: "sad", label: "Sad", shared: "sad" },
    { id: "sleep", label: "Sleeping", shared: "sleep" },
    { id: "sparkle", label: "Sparkle eyes" },
    { id: "fan", label: "Open tail fan" },
    { id: "crest", label: "Crest bob" },
    { id: "tilt", label: "Head tilt" },
  ],
  pando: [
    { id: "idle", label: "Idle", shared: "idle" },
    { id: "blink", label: "Blink", shared: "blink" },
    { id: "happy", label: "Happy", shared: "happy" },
    { id: "talk", label: "Talking", shared: "talk" },
    { id: "listen", label: "Listening", shared: "listen" },
    { id: "think", label: "Thinking", shared: "think" },
    { id: "sad", label: "Sad", shared: "sad" },
    { id: "sleep", label: "Sleeping", shared: "sleep" },
    { id: "curious", label: "Curious eyes" },
    { id: "question", label: "Question mark" },
    { id: "swish", label: "Tail swish" },
    { id: "hop", label: "Happy hop" },
    { id: "tongue", label: "Cheeky tongue" },
  ],
  ullu: [
    { id: "idle", label: "Idle", shared: "idle" },
    { id: "blink", label: "Blink", shared: "blink" },
    { id: "happy", label: "Happy", shared: "happy" },
    { id: "talk", label: "Talking", shared: "talk" },
    { id: "listen", label: "Listening", shared: "listen" },
    { id: "think", label: "Thinking", shared: "think" },
    { id: "sad", label: "Sad", shared: "sad" },
    { id: "sleep", label: "Sleeping", shared: "sleep" },
    { id: "alternateBlink", label: "Slow blink" },
    { id: "hmm", label: "Hmm" },
    { id: "glasses", label: "Study glasses" },
    { id: "flap", label: "Wing flap" },
  ],
};

export function sharedStateFor(mood: CharacterMood | string | undefined): SharedState {
  if (mood === "talk" || mood === "working") return "talk";
  if (mood === "listen" || mood === "listening") return "listen";
  if (mood === "think" || mood === "thinking") return "think";
  if (mood === "happy" || mood === "wave") return "happy";
  if (mood === "sad" || mood === "error") return "sad";
  if (mood === "sleep") return "sleep";
  if (mood === "blink") return "blink";
  return "idle";
}

export function expressionFor(helperId: HelperId, mood: CharacterMood | string | undefined, cue?: string): string {
  if (cue) return cue;
  const state = sharedStateFor(mood);
  if (state === "think") {
    if (helperId === "raja") return "focus";
    if (helperId === "gaju") return "trunkThink";
    if (helperId === "pando") return "question";
    if (helperId === "ullu") return "hmm";
  }
  if (state === "happy") {
    if (helperId === "raja") return "grin";
    if (helperId === "gaju") return "trunkHappy";
    if (helperId === "mira") return "sparkle";
    if (helperId === "pando") return "tongue";
  }
  if (state === "listen" && helperId === "mira") return "tilt";
  if (state === "talk" && helperId === "mira") return "crest";
  if (state === "idle" && helperId === "gaju") return "soft";
  if (state === "idle" && helperId === "pando") return "curious";
  if (state === "idle" && helperId === "ullu") return "alternateBlink";
  if (state === "blink" && helperId === "ullu") return "alternateBlink";
  return state;
}

export function doneExpression(helperId: HelperId): string {
  if (helperId === "raja") return "proud";
  if (helperId === "gaju") return "trunkHappy";
  if (helperId === "mira") return "fan";
  if (helperId === "pando") return "hop";
  return "flap";
}

export function greetExpression(helperId: HelperId): string {
  if (helperId === "raja") return "wink";
  if (helperId === "gaju") return "ears";
  if (helperId === "mira") return "fan";
  if (helperId === "pando") return "hop";
  return "flap";
}

export function isKnowledgeQuestion(text: string): boolean {
  return /\b(study|learn|explain|what is|why|how does|homework|exam|meaning|define|knowledge)\b/i.test(text);
}

export function isNightInIndia(now = new Date()): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now));
  return hour >= 22 || hour < 6;
}
