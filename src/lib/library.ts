export interface LibraryFile {
  id: string;
  name: string;
  folder: string;
  mimeType: string;
  size: number;
  createdAt: string;
  source: "upload" | "chat" | "job" | "voice" | "skill";
  repoPath?: string;
  releaseUrl?: string;
  textPreview?: string;
}

const DB_NAME = "lumen-library";
const STORE = "files";
const INDEX = "lumen.library.index.v1";
const FOLDERS = "lumen.library.folders.v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function loadLibraryIndex(): LibraryFile[] {
  try {
    return JSON.parse(localStorage.getItem(INDEX) || "[]") as LibraryFile[];
  } catch {
    return [];
  }
}

export function saveLibraryIndex(files: LibraryFile[]): void {
  localStorage.setItem(INDEX, JSON.stringify(files));
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.library = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
}

export async function putLibraryBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLibraryBlob(id: string): Promise<Blob | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteLibraryBlob(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function addLibraryFile(file: File | Blob, meta: Partial<LibraryFile> & { name: string }): Promise<LibraryFile> {
  const id = meta.id || `lib_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  const blob = file instanceof Blob ? file : new Blob([file]);
  await putLibraryBlob(id, blob);
  const record: LibraryFile = {
    id,
    name: meta.name,
    folder: meta.folder || "Inbox",
    mimeType: meta.mimeType || blob.type || "application/octet-stream",
    size: blob.size,
    createdAt: meta.createdAt || new Date().toISOString(),
    source: meta.source || "upload",
    repoPath: meta.repoPath,
    releaseUrl: meta.releaseUrl,
    textPreview: meta.textPreview,
  };
  const next = [record, ...loadLibraryIndex().filter((f) => f.id !== id)];
  saveLibraryIndex(next);
  return record;
}

export function searchLibrary(files: LibraryFile[], query: string, folder = ""): LibraryFile[] {
  const q = query.trim().toLowerCase();
  return files.filter((f) => (!folder || f.folder === folder) && (!q || `${f.name} ${f.folder} ${f.mimeType}`.toLowerCase().includes(q)));
}

export function loadLibraryFolders(): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(FOLDERS) || "[]") as string[];
    return Array.from(new Set(["Inbox", "Chat", "Jobs", "Voice", "Skills", "Pages", ...stored]));
  } catch {
    return ["Inbox", "Chat", "Jobs", "Voice", "Skills", "Pages"];
  }
}

export function saveLibraryFolders(folders: string[]): void {
  localStorage.setItem(FOLDERS, JSON.stringify(Array.from(new Set(folders.filter(Boolean)))));
}

export function moveLibraryFile(id: string, folder: string): LibraryFile[] {
  const next = loadLibraryIndex().map((file) => (file.id === id ? { ...file, folder } : file));
  saveLibraryIndex(next);
  return next;
}
