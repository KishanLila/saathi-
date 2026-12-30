export interface UndoOffer {
  id: number;
  message: string;
  undo: () => void | Promise<void>;
}

type Listener = (offer: UndoOffer | null) => void;

let nextId = 1;
let current: UndoOffer | null = null;
let timer = 0;
const listeners = new Set<Listener>();

function emit(): void {
  listeners.forEach((listener) => listener(current));
}

export function onUndoOffer(listener: Listener): () => void {
  listeners.add(listener);
  listener(current);
  return () => listeners.delete(listener);
}

export function offerUndo(message: string, undo: () => void | Promise<void>): void {
  window.clearTimeout(timer);
  current = { id: nextId++, message, undo };
  emit();
  timer = window.setTimeout(() => {
    current = null;
    emit();
  }, 6000);
}

export async function runUndo(): Promise<void> {
  const offer = current;
  current = null;
  window.clearTimeout(timer);
  emit();
  if (offer) await offer.undo();
}

export function dismissUndo(): void {
  current = null;
  window.clearTimeout(timer);
  emit();
}
