import { encryptJson } from "./crypto";
import { addLibraryFile } from "./library";

export interface ScanFields {
  name?: string;
  amount?: string;
  date?: string;
  idNumber?: string;
  kind: "bill" | "receipt" | "id" | "document";
  sensitive: boolean;
}

export function detectSensitive(text: string): boolean {
  return /\b\d{4}\s?\d{4}\s?\d{4}\b/.test(text) || /\b[A-Z]{5}\d{4}[A-Z]\b/.test(text) || /aadhaar|aadhar|permanent account|pan card/i.test(text);
}

export function extractScanFields(text: string): ScanFields {
  const sensitive = detectSensitive(text);
  const amount = text.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i)?.[1];
  const date = text.match(/\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|20\d{2}-\d{2}-\d{2})\b/)?.[1];
  const pan = text.match(/\b[A-Z]{5}\d{4}[A-Z]\b/)?.[0];
  const aadhaar = text.match(/\b\d{4}\s?\d{4}\s?\d{4}\b/)?.[0];
  const name = text.match(/(?:name|नाम|નામ)\s*[:\-]\s*([A-Za-z\u0900-\u097F\u0A80-\u0AFF ]{3,40})/i)?.[1]?.trim();
  return {
    name,
    amount,
    date,
    idNumber: pan || aadhaar,
    kind: sensitive ? "id" : amount ? "bill" : /receipt|invoice/i.test(text) ? "receipt" : "document",
    sensitive,
  };
}

export function folderFor(fields: ScanFields): string {
  if (fields.kind === "id") return "IDs";
  if (fields.kind === "bill") return "Bills";
  if (fields.kind === "receipt") return "Receipts";
  return "Documents";
}

export async function enhanceImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const gray = image.data[i] * 0.3 + image.data[i + 1] * 0.59 + image.data[i + 2] * 0.11;
    const boosted = gray > 150 ? 255 : gray < 90 ? 0 : gray;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = boosted;
  }
  ctx.putImageData(image, 0, 0);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.9));
}

export async function ocrImage(blob: Blob, onProgress?: (text: string) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(["eng", "hin", "guj"], 1, {
    logger: (m) => {
      if (m.status) onProgress?.(`${m.status} ${Math.round((m.progress || 0) * 100)}%`);
    },
  });
  try {
    const result = await worker.recognize(blob);
    return result.data.text || "";
  } finally {
    await worker.terminate();
  }
}

export async function saveScan(opts: {
  blob: Blob;
  name: string;
  text: string;
  fields: ScanFields;
  passphrase: string;
}): Promise<{ folder: string; encrypted: boolean }> {
  const folder = folderFor(opts.fields);
  if (opts.fields.sensitive) {
    if (!opts.passphrase) throw new Error("Set a results passphrase in Settings before saving an Aadhaar or PAN scan.");
    const encrypted = await encryptJson({ name: opts.name, text: opts.text, fields: opts.fields }, opts.passphrase);
    const blob = new Blob([JSON.stringify(encrypted)], { type: "application/json" });
    await addLibraryFile(blob, { name: `${opts.name}.secure.json`, folder, mimeType: "application/json", source: "upload", textPreview: "Encrypted ID document" });
    return { folder, encrypted: true };
  }
  await addLibraryFile(opts.blob, { name: opts.name, folder, mimeType: opts.blob.type || "image/jpeg", source: "upload", textPreview: opts.text.slice(0, 400) });
  return { folder, encrypted: false };
}
