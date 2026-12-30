import { addLibraryFile, type LibraryFile } from "./library";

export function extractHtmlPage(text: string): string | null {
  const fenced = text.match(/```html\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.includes("<")) return fenced[1].trim();
  if (/<!doctype html>|<html[\s>]/i.test(text)) return text.trim();
  return null;
}

export async function saveHtmlPage(title: string, html: string): Promise<LibraryFile> {
  const safe = html.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  const blob = new Blob([safe], { type: "text/html" });
  return addLibraryFile(blob, {
    name: `${title.replace(/[^\w\- ]+/g, "").slice(0, 40) || "page"}.html`,
    folder: "Pages",
    mimeType: "text/html",
    source: "chat",
    textPreview: title,
  });
}
