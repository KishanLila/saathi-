export type HelperEventKind = "routine" | "mail" | "job" | "agent" | "error" | "chat" | "parcel" | "challenge" | "bill" | "brief" | "price" | "occasion" | "market" | "deriv" | "train" | "govt" | "health";

export interface HelperEvent {
  kind: HelperEventKind;
  title: string;
  detail?: string;
  ok?: boolean;
}

type Listener = (event: HelperEvent) => void;

const listeners = new Set<Listener>();

export function onHelperEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitHelperEvent(event: HelperEvent): void {
  listeners.forEach((listener) => listener(event));
}
