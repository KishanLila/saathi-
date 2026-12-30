import { detectLanguage, languageInstruction } from "./language";
import { chatProfilePrompt } from "./profile";
import type { AppSettings } from "../types";
import { runChat } from "../providers";

export function parseReplyOptions(text: string): string[] {
  const numbered = [...text.matchAll(/(?:^|\n)\s*(?:\d+[\).\:-]|[-*])\s*(.+)/g)].map((m) => m[1].trim()).filter(Boolean);
  if (numbered.length >= 2) return numbered.slice(0, 3);
  return text
    .split(/\n{2,}/)
    .map((part) => part.replace(/^\s*(?:\d+[\).\:-]|[-*])\s*/, "").trim())
    .filter((part) => part.length > 1)
    .slice(0, 3);
}

export function whatsappLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function draftWhatsAppReplies(opts: {
  settings: AppSettings;
  incoming: string;
  imageDataUrl?: string;
}): Promise<string[]> {
  const detected = detectLanguage(opts.incoming || "WhatsApp screenshot");
  const profile = chatProfilePrompt();
  const result = await runChat({
    settings: opts.settings,
    messages: [
      {
        id: "wa1",
        role: "user",
        content: `Draft 2 or 3 WhatsApp replies to this message. Number them. Do not send anything.\n\n${opts.incoming || "(see screenshot)"}`,
        createdAt: Date.now(),
        images: opts.imageDataUrl ? [{ mimeType: "image/jpeg", dataUrl: opts.imageDataUrl, name: "whatsapp.jpg" }] : undefined,
      },
    ],
    system: `${opts.settings.systemPrompt}\n${languageInstruction(detected)}\nMatch the About me writing style.\n${profile}\nReturn only the numbered reply options.`,
    handlers: { onText: () => {} },
  });
  const options = parseReplyOptions(result.text || "");
  return options.length ? options : [result.text || "Could not draft a reply."];
}
