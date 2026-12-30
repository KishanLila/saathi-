import { useEffect, useState } from "react";
import { dismissUndo, onUndoOffer, runUndo, type UndoOffer } from "../lib/undo";

export function UndoSnackbar() {
  const [offer, setOffer] = useState<UndoOffer | null>(null);
  useEffect(() => onUndoOffer(setOffer), []);
  if (!offer) return null;
  return (
    <div className="undo-snackbar" role="status">
      <span>{offer.message}</span>
      <button type="button" className="primary" onClick={() => void runUndo()}>Undo</button>
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => dismissUndo()}>×</button>
    </div>
  );
}
