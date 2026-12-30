import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { nowIso, readJson, uid, writeJson, ROOT } from "./io.mjs";

const SMALL = 800_000;

function mimeFor(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".md") || lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".webm") || lower.endsWith(".mp3") || lower.endsWith(".wav")) return "audio/webm";
  return "application/octet-stream";
}

export async function ingestJobFiles(workspace, names, folder = "Jobs") {
  if (!names?.length) return [];
  const index = await readJson("library/index.json", { files: [] });
  const added = [];
  await mkdir(path.join(ROOT, "library", "files"), { recursive: true });
  for (const name of names) {
    const src = path.join(workspace, name);
    let info;
    try {
      info = await stat(src);
    } catch {
      continue;
    }
    if (!info.isFile()) continue;
    const id = uid("lib");
    const safe = name.replace(/[^\w.-]+/g, "_");
    const record = {
      id,
      name,
      folder,
      mimeType: mimeFor(name),
      size: info.size,
      createdAt: nowIso(),
      source: "job",
    };
    if (info.size <= SMALL) {
      const repoPath = `library/files/${id}-${safe}`;
      await copyFile(src, path.join(ROOT, repoPath));
      record.repoPath = repoPath;
    } else {
      record.repoPath = "";
      record.note = "Large job file stayed in the Actions artifact. Download it from the workflow run.";
    }
    index.files = [record, ...(index.files || [])];
    added.push(record);
  }
  await writeJson("library/index.json", index);
  return added;
}

export async function listLibraryFiles() {
  try {
    return await readdir(path.join(ROOT, "library", "files"));
  } catch {
    return [];
  }
}
