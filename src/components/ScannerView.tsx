import { useState } from "react";
import { enhanceImage, extractScanFields, ocrImage, saveScan } from "../lib/scanner";
import type { AppSettings } from "../types";

export function ScannerView({ settings }: { settings: AppSettings }) {
  const [preview, setPreview] = useState("");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [blob, setBlob] = useState<Blob | null>(null);

  async function onFile(file: File) {
    setStatus("Enhancing…");
    const enhanced = await enhanceImage(file);
    setBlob(enhanced);
    setPreview(URL.createObjectURL(enhanced));
    setStatus("Reading text…");
    const ocr = await ocrImage(enhanced, setStatus);
    setText(ocr);
    setStatus("Ready to save.");
  }

  if (!settings.connectors.scanner) {
    return (
      <div className="page">
        <h1>Scanner</h1>
        <p className="muted">Turn on Document scanner in Connectors.</p>
      </div>
    );
  }

  const fields = extractScanFields(text);

  return (
    <div className="page">
      <h1>Document scanner</h1>
      <p className="muted">Take a photo or upload a bill, receipt, or ID. OCR reads English, Hindi, and Gujarati. Aadhaar and PAN scans are encrypted with your passphrase.</p>
      <section className="card">
        <input type="file" accept="image/*" capture="environment" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
        {preview && <img src={preview} alt="Scan preview" style={{ maxWidth: "100%", borderRadius: 12 }} />}
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="muted">
          {fields.kind} {fields.name || ""} {fields.amount || ""} {fields.date || ""} {fields.sensitive ? "sensitive ID" : ""}
        </p>
        <button
          className="primary"
          onClick={() => {
            if (!blob) return;
            void saveScan({
              blob,
              name: `scan-${Date.now()}.jpg`,
              text,
              fields,
              passphrase: settings.resultsPassphrase,
            })
              .then((saved) => setStatus(`Saved to Library / ${saved.folder}${saved.encrypted ? " as an encrypted file" : ""}.`))
              .catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
          }}
        >
          Save to Library
        </button>
        <p className="hint">{status}</p>
      </section>
    </div>
  );
}
