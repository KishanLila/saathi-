import { useEffect, useMemo, useState } from "react";
import { getBinaryFile, putBinary, putFile, readJsonFile, writeJsonFile } from "../lib/github";
import { t } from "../lib/i18n";
import {
  addLibraryFile,
  deleteLibraryBlob,
  getLibraryBlob,
  loadLibraryFolders,
  loadLibraryIndex,
  moveLibraryFile,
  putLibraryBlob,
  saveLibraryFolders,
  saveLibraryIndex,
  searchLibrary,
  type LibraryFile,
} from "../lib/library";
import { offerUndo } from "../lib/undo";
import type { AppSettings } from "../types";

const SMALL = 800_000;

export function LibraryView({ settings, onAttach }: { settings: AppSettings; onAttach?: (file: LibraryFile) => void }) {
  const [files, setFiles] = useState<LibraryFile[]>(() => loadLibraryIndex());
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("");
  const [newFolder, setNewFolder] = useState("");
  const [knownFolders, setKnownFolders] = useState<string[]>(() => loadLibraryFolders());
  const [preview, setPreview] = useState<{ file: LibraryFile; url: string; text?: string } | null>(null);
  const [status, setStatus] = useState("");

  const folders = useMemo(() => Array.from(new Set([...knownFolders, ...files.map((f) => f.folder)])), [files, knownFolders]);
  const shown = searchLibrary(files, query, folder);

  useEffect(() => {
    saveLibraryIndex(files);
  }, [files]);

  async function cacheRemote(item: LibraryFile) {
    if (await getLibraryBlob(item.id)) return;
    if (item.repoPath) {
      const raw = await getBinaryFile(settings, item.repoPath);
      if (raw) {
        await addLibraryFile(new Blob([raw.bytes.slice()], { type: item.mimeType }), { ...item });
        return;
      }
    }
    if (item.releaseUrl) {
      const res = await fetch(item.releaseUrl);
      if (res.ok) await addLibraryFile(await res.blob(), { ...item });
    }
  }

  async function syncRepo() {
    if (!settings.githubOwner || !settings.githubRepo) return;
    try {
      const remote = await readJsonFile<{ files: LibraryFile[] }>(settings, "library/index.json", { files: [] });
      const merged = [...loadLibraryIndex()];
      for (const item of remote.files || []) {
        if (!merged.some((f) => f.id === item.id)) merged.push(item);
        await cacheRemote(item).catch(() => {});
      }
      setFiles(merged);
      setStatus(remote.files?.length ? `Synced ${remote.files.length} library file(s) from the repo.` : "");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    void syncRepo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.githubOwner, settings.githubRepo, settings.githubBranch]);

  async function upload(list: FileList | null) {
    if (!list) return;
    const added: LibraryFile[] = [];
    for (const file of Array.from(list)) {
      const record = await addLibraryFile(file, {
        name: file.name,
        folder: folder || "Inbox",
        mimeType: file.type,
        source: file.type.startsWith("audio/") ? "voice" : "upload",
      });
      if (settings.githubToken) {
        try {
          if (file.size <= SMALL) {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const repoPath = `library/files/${record.id}-${file.name.replace(/[^\w.-]+/g, "_")}`;
            await putBinary(settings, repoPath, bytes, `Add library file ${file.name}`);
            record.repoPath = repoPath;
          } else {
            record.releaseUrl = await uploadReleaseAsset(settings, file, record.id);
          }
        } catch (err) {
          setStatus(err instanceof Error ? err.message : String(err));
        }
      }
      added.push(record);
    }
    const next = [...added, ...loadLibraryIndex().filter((f) => !added.some((a) => a.id === f.id))];
    setFiles(next);
    if (settings.githubToken) await writeJsonFile(settings, "library/index.json", { files: next }, "Update library index");
  }

  async function openPreview(file: LibraryFile) {
    let blob = await getLibraryBlob(file.id);
    if (!blob) {
      await cacheRemote(file).catch(() => {});
      blob = await getLibraryBlob(file.id);
    }
    if (!blob) {
      setStatus("File is listed but not cached on this device yet.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const text = file.mimeType.startsWith("text/") || file.name.endsWith(".md") || file.name.endsWith(".json") ? await blob.text() : undefined;
    setPreview({ file, url, text });
  }

  async function download(file: LibraryFile) {
    const blob = (await getLibraryBlob(file.id)) || (await cacheRemote(file).then(() => getLibraryBlob(file.id)));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function share(file: LibraryFile) {
    const blob = await getLibraryBlob(file.id);
    if (!blob) return;
    const shareFile = new File([blob], file.name, { type: file.mimeType });
    if (navigator.share && navigator.canShare?.({ files: [shareFile] })) {
      await navigator.share({ files: [shareFile], title: file.name });
      return;
    }
    await download(file);
  }

  async function remove(file: LibraryFile) {
    if (!confirm(`Delete “${file.name}”? You can undo this from the snackbar.`)) return;
    const blob = await getLibraryBlob(file.id);
    await deleteLibraryBlob(file.id);
    const next = files.filter((f) => f.id !== file.id);
    setFiles(next);
    if (settings.githubToken) await writeJsonFile(settings, "library/index.json", { files: next }, "Update library index");
    offerUndo("Library file deleted", async () => {
      if (blob) await putLibraryBlob(file.id, blob);
      const restored = [file, ...next];
      setFiles(restored);
      saveLibraryIndex(restored);
    });
  }

  function createFolder() {
    const name = newFolder.trim();
    if (!name) return;
    const next = Array.from(new Set([...knownFolders, name]));
    setKnownFolders(next);
    saveLibraryFolders(next);
    setFolder(name);
    setNewFolder("");
  }

  async function move(file: LibraryFile, nextFolder: string) {
    const next = moveLibraryFile(file.id, nextFolder);
    setFiles(next);
    if (settings.githubToken) await writeJsonFile(settings, "library/index.json", { files: next }, "Move library file");
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "library")}</h1>
      <p className="muted">Uploads, chat attachments, voice notes, and background job files live here.</p>
      <div className="row-actions">
        <label className="file-btn primary">
          Upload
          <input type="file" multiple hidden onChange={(e) => void upload(e.target.files)} />
        </label>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search files" />
        <select value={folder} onChange={(e) => setFolder(e.target.value)}>
          <option value="">All folders</option>
          {folders.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
        <input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="New folder" />
        <button onClick={createFolder}>Add folder</button>
      </div>
      <p className="hint">{status}</p>
      {shown.map((file) => (
        <section key={file.id} className="card file-card">
          <strong>{file.name}</strong>
          <p className="muted">{file.folder} · {file.mimeType} · {Math.round(file.size / 1024)} KB · {file.source}</p>
          <div className="row-actions">
            <button onClick={() => void openPreview(file)}>Preview</button>
            <button onClick={() => void download(file)}>Download</button>
            <button onClick={() => void share(file)}>Share</button>
            {onAttach && <button onClick={() => onAttach(file)}>Attach to chat</button>}
            <select value={file.folder} onChange={(e) => void move(file, e.target.value)}>
              {folders.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <button onClick={() => void remove(file)}>Delete</button>
          </div>
        </section>
      ))}
      {preview && (
        <div className="preview-modal" onClick={() => setPreview(null)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <strong>{preview.file.name}</strong>
            {preview.file.mimeType.startsWith("image/") && <img className="attach" src={preview.url} alt={preview.file.name} />}
            {preview.file.mimeType.startsWith("audio/") && <audio controls src={preview.url} />}
            {preview.file.mimeType === "application/pdf" && <iframe title={preview.file.name} src={preview.url} className="pdf-frame" />}
            {preview.text && <pre>{preview.text.slice(0, 8000)}</pre>}
            {!preview.file.mimeType.startsWith("image/") && !preview.file.mimeType.startsWith("audio/") && preview.file.mimeType !== "application/pdf" && !preview.text && (
              <p className="muted">No inline preview for this file type. Download it instead.</p>
            )}
            <button onClick={() => setPreview(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

async function uploadReleaseAsset(settings: AppSettings, file: File, id: string): Promise<string> {
  const repo = `${settings.githubOwner}/${settings.githubRepo}`;
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${settings.githubToken}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  let release = await fetch(`https://api.github.com/repos/${repo}/releases/tags/library`, { headers }).then((r) => (r.ok ? r.json() : null));
  if (!release) {
    const created = await fetch(`https://api.github.com/repos/${repo}/releases`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ tag_name: "library", name: "Saathi library", body: "Large files from the Saathi library." }),
    });
    if (!created.ok) throw new Error(`Could not create library release (${created.status})`);
    release = await created.json();
  }
  const uploaded = await fetch(`https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(`${id}-${file.name}`)}`, {
    method: "POST",
    headers: { ...headers, "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  if (!uploaded.ok) throw new Error(`Release upload failed (${uploaded.status})`);
  const asset = (await uploaded.json()) as { browser_download_url: string };
  await putFile(settings, `library/files/${id}.url.txt`, asset.browser_download_url, `Record large library file ${file.name}`);
  return asset.browser_download_url;
}
