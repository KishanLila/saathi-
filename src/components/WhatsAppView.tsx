import { useEffect, useState } from "react";
import { consumeSharedPayload } from "../lib/native";
import { draftWhatsAppReplies, whatsappLink } from "../lib/whatsapp";
import type { AppSettings } from "../types";

export function WhatsAppView({ settings }: { settings: AppSettings }) {
  const [incoming, setIncoming] = useState("");
  const [image, setImage] = useState("");
  const [replies, setReplies] = useState<string[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    void consumeSharedPayload().then((shared) => {
      if (shared?.text) setIncoming(shared.text);
      if (shared?.imageDataUrl) setImage(shared.imageDataUrl);
    });
  }, []);

  if (!settings.connectors.whatsapp) {
    return (
      <div className="page">
        <h1>WhatsApp</h1>
        <p className="muted">Turn on WhatsApp reply helper in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>WhatsApp reply helper</h1>
      <p className="muted">Share a message or screenshot into Saathi, or paste it here. You get 2 or 3 drafts. Nothing is sent until you copy it or open WhatsApp yourself.</p>
      <section className="card">
        <textarea rows={5} value={incoming} onChange={(e) => setIncoming(e.target.value)} placeholder="Paste the WhatsApp message" />
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => setImage(String(reader.result || ""));
            reader.readAsDataURL(file);
          }}
        />
        {image && <img src={image} alt="Shared screenshot" style={{ maxWidth: "100%", borderRadius: 12 }} />}
        <button
          className="primary"
          onClick={() => {
            setStatus("Drafting…");
            void draftWhatsAppReplies({ settings, incoming, imageDataUrl: image || undefined })
              .then((options) => {
                setReplies(options);
                setStatus("");
              })
              .catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
          }}
        >
          Draft replies
        </button>
        {replies.map((reply) => (
          <div key={reply} className="card">
            <p>{reply}</p>
            <div className="row-actions">
              <button onClick={() => void navigator.clipboard.writeText(reply).then(() => setStatus("Copied."))}>Copy</button>
              <a className="file-btn" href={whatsappLink(reply)} target="_blank" rel="noreferrer">Open WhatsApp</a>
            </div>
          </div>
        ))}
        <p className="hint">{status}</p>
      </section>
    </div>
  );
}
