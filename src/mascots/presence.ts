export interface CharacterPresence {
  mood: string;
  cue?: string;
  helperId?: string;
  knowledge?: boolean;
}

type Listener = (state: CharacterPresence) => void;

let current: CharacterPresence = { mood: "idle" };
const listeners = new Set<Listener>();

export function getCharacterPresence(): CharacterPresence {
  return current;
}

export function setCharacterPresence(next: Partial<CharacterPresence>): void {
  current = { ...current, ...next };
  listeners.forEach((listener) => listener(current));
  window.dispatchEvent(new CustomEvent("saathi-character-presence", { detail: current }));
}

export function onCharacterPresence(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
