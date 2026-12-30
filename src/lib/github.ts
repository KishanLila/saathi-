import type { AppSettings, JobsFile, MailConfig, ResultsFile, RoutinesFile } from "../types";
import { decryptJson, isEncrypted } from "./crypto";

const API = "https://api.github.com";

export interface RepoFile {
  path: string;
  sha: string;
  text: string;
}

function headers(settings: AppSettings, extra?: Record<string, string>): HeadersInit {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...extra,
  };
  if (settings.githubToken) h.Authorization = `Bearer ${settings.githubToken}`;
  return h;
}

function repoPath(settings: AppSettings): string {
  if (!settings.githubOwner || !settings.githubRepo) {
    throw new Error("Add your GitHub username and repository name in Settings.");
  }
  return `${settings.githubOwner}/${settings.githubRepo}`;
}

export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

export function fromBase64(text: string): string {
  const bin = atob(text.replace(/\n/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export async function getFile(settings: AppSettings, path: string): Promise<RepoFile | null> {
  const raw = await getFileRaw(settings, path);
  if (!raw) return null;
  return { path, sha: raw.sha, text: fromBase64(raw.base64) };
}

export function base64ToBytes(text: string): Uint8Array {
  const bin = atob(text.replace(/\n/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function getBinaryFile(settings: AppSettings, path: string): Promise<{ sha: string; bytes: Uint8Array } | null> {
  const raw = await getFileRaw(settings, path);
  if (!raw) return null;
  return { sha: raw.sha, bytes: base64ToBytes(raw.base64) };
}

async function getFileRaw(settings: AppSettings, path: string): Promise<{ sha: string; base64: string } | null> {
  const url = `${API}/repos/${repoPath(settings)}/contents/${path}?ref=${encodeURIComponent(settings.githubBranch || "main")}`;
  const res = await fetch(url, { headers: headers(settings) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub read failed (${res.status}): ${await res.text()}`);
  const json = (await res.json()) as { sha: string; content: string };
  return { sha: json.sha, base64: (json.content || "").replace(/\n/g, "") };
}

export async function putFile(settings: AppSettings, path: string, text: string, message: string, sha?: string): Promise<void> {
  if (!settings.githubToken) throw new Error("Paste a GitHub token in Settings to save to the repo.");
  const body = {
    message,
    content: toBase64(text),
    branch: settings.githubBranch || "main",
    sha,
  };
  const res = await fetch(`${API}/repos/${repoPath(settings)}/contents/${path}`, {
    method: "PUT",
    headers: headers(settings, { "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  if (res.status === 409 || res.status === 422) {
    const fresh = await getFile(settings, path);
    const retry = await fetch(`${API}/repos/${repoPath(settings)}/contents/${path}`, {
      method: "PUT",
      headers: headers(settings, { "Content-Type": "application/json" }),
      body: JSON.stringify({ ...body, sha: fresh?.sha }),
    });
    if (!retry.ok) throw new Error(`GitHub write failed (${retry.status}): ${await retry.text()}`);
    return;
  }
  if (!res.ok) throw new Error(`GitHub write failed (${res.status}): ${await res.text()}`);
}

export async function readJsonFile<T>(settings: AppSettings, path: string, fallback: T): Promise<T> {
  const file = await getFile(settings, path);
  if (!file) return fallback;
  return JSON.parse(file.text) as T;
}

export async function writeJsonFile(settings: AppSettings, path: string, value: unknown, message: string): Promise<void> {
  const current = await getFile(settings, path);
  await putFile(settings, path, `${JSON.stringify(value, null, 2)}\n`, message, current?.sha);
}

export async function loadRoutines(settings: AppSettings): Promise<RoutinesFile> {
  return readJsonFile(settings, "routines/routines.json", { timezone: "Asia/Kolkata", routines: [] });
}

export async function saveRoutines(settings: AppSettings, data: RoutinesFile): Promise<void> {
  await writeJsonFile(settings, "routines/routines.json", data, "Update routines from Saathi");
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.routines = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
}

export async function loadJobs(settings: AppSettings): Promise<JobsFile> {
  return readJsonFile(settings, "routines/jobs.json", { jobs: [] });
}

export async function saveJobs(settings: AppSettings, data: JobsFile): Promise<void> {
  await writeJsonFile(settings, "routines/jobs.json", data, "Update jobs from Saathi");
}

export async function loadMailConfig(settings: AppSettings): Promise<MailConfig> {
  return readJsonFile(settings, "routines/mail.json", {
    enabled: false,
    everyHours: 2,
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    maxEmails: 12,
    notify: true,
    query: "in:inbox newer_than:2d",
  });
}

export async function saveMailConfig(settings: AppSettings, data: MailConfig): Promise<void> {
  await writeJsonFile(settings, "routines/mail.json", data, "Update mail settings from Saathi");
}

export async function loadResults(settings: AppSettings): Promise<ResultsFile> {
  const raw = await readJsonFile<ResultsFile>(settings, "routines/results.json", {
    updatedAt: null,
    encrypted: false,
    items: [],
  });
  if (isEncrypted(raw) || raw.encrypted) {
    if (!settings.resultsPassphrase) {
      throw new Error("Results are encrypted. Enter your passphrase in Settings.");
    }
    const items = await decryptJson<ResultsFile["items"]>(raw as never, settings.resultsPassphrase);
    return { updatedAt: raw.updatedAt, encrypted: true, items: items || [] };
  }
  return raw;
}

export async function dispatchWorkflow(settings: AppSettings, workflow: string, inputs: Record<string, string> = {}): Promise<void> {
  if (!settings.githubToken) throw new Error("Paste a GitHub token in Settings to start background work.");
  const res = await fetch(`${API}/repos/${repoPath(settings)}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: headers(settings, { "Content-Type": "application/json" }),
    body: JSON.stringify({ ref: settings.githubBranch || "main", inputs }),
  });
  if (!res.ok) throw new Error(`Could not start workflow (${res.status}): ${await res.text()}`);
}

export async function listRecentRuns(settings: AppSettings): Promise<{ id: number; name: string; status: string; conclusion: string | null; html_url: string; created_at: string; updated_at?: string; run_started_at?: string }[]> {
  const res = await fetch(`${API}/repos/${repoPath(settings)}/actions/runs?per_page=20`, { headers: headers(settings) });
  if (!res.ok) throw new Error(`Could not read Actions runs (${res.status})`);
  const json = (await res.json()) as { workflow_runs: { id: number; name: string; status: string; conclusion: string | null; html_url: string; created_at: string; updated_at?: string; run_started_at?: string }[] };
  return json.workflow_runs || [];
}

export async function loadParcels(settings: AppSettings) {
  return readJsonFile(settings, "routines/parcels.json", { parcels: [] as import("./parcels").ParcelRecord[] });
}

export async function saveParcels(settings: AppSettings, data: unknown): Promise<void> {
  await writeJsonFile(settings, "routines/parcels.json", data, "Update parcels from Saathi");
}

export async function loadChallenges(settings: AppSettings) {
  return readJsonFile(settings, "routines/challenges.json", { challenges: [] as ChallengeRecord[] });
}

export async function saveChallenges(settings: AppSettings, data: unknown): Promise<void> {
  await writeJsonFile(settings, "routines/challenges.json", data, "Answer a Saathi security check");
}

export async function loadSuggestions(settings: AppSettings) {
  return readJsonFile(settings, "routines/suggestions.json", { suggestions: [] as import("./parcels").Suggestion[] });
}

export async function saveSuggestions(settings: AppSettings, data: unknown): Promise<void> {
  await writeJsonFile(settings, "routines/suggestions.json", data, "Update routine suggestions from Saathi");
}

export interface ChallengeRecord {
  id: string;
  jobId?: string;
  parcelId?: string;
  kind: string;
  url: string;
  prompt: string;
  screenshot?: string;
  status: string;
  reply?: string;
  createdAt: string;
}

export async function loadScreenshotDataUrl(settings: AppSettings, path: string): Promise<string> {
  const file = await getFileRaw(settings, path);
  if (!file?.base64) return "";
  return `data:image/png;base64,${file.base64}`;
}

export async function listDir(settings: AppSettings, dir: string): Promise<{ name: string; path: string; type: string; sha: string }[]> {
  const res = await fetch(`${API}/repos/${repoPath(settings)}/contents/${dir}?ref=${encodeURIComponent(settings.githubBranch || "main")}`, {
    headers: headers(settings),
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`GitHub list failed (${res.status})`);
  return (await res.json()) as { name: string; path: string; type: string; sha: string }[];
}

export async function deleteRepoFile(settings: AppSettings, path: string, message: string): Promise<void> {
  const current = await getFile(settings, path);
  if (!current) return;
  const res = await fetch(`${API}/repos/${repoPath(settings)}/contents/${path}`, {
    method: "DELETE",
    headers: headers(settings, { "Content-Type": "application/json" }),
    body: JSON.stringify({ message, sha: current.sha, branch: settings.githubBranch || "main" }),
  });
  if (!res.ok) throw new Error(`GitHub delete failed (${res.status}): ${await res.text()}`);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

export async function putBinary(settings: AppSettings, path: string, bytes: Uint8Array, message: string): Promise<void> {
  if (!settings.githubToken) throw new Error("Paste a GitHub token in Settings to save to the repo.");
  const current = await getFileRaw(settings, path);
  const res = await fetch(`${API}/repos/${repoPath(settings)}/contents/${path}`, {
    method: "PUT",
    headers: headers(settings, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      message,
      content: bytesToBase64(bytes),
      branch: settings.githubBranch || "main",
      sha: current?.sha,
    }),
  });
  if (!res.ok) throw new Error(`GitHub write failed (${res.status}): ${await res.text()}`);
}

export interface RoutineStateFile {
  routines: Record<string, { lastRunAt?: string; status?: string }>;
  mail: { lastRunAt?: string | null };
  jobs: Record<string, unknown>;
}

export async function loadState(settings: AppSettings): Promise<RoutineStateFile> {
  return readJsonFile<RoutineStateFile>(settings, "routines/state.json", { routines: {}, mail: { lastRunAt: null }, jobs: {} });
}

export async function testGithub(settings: AppSettings): Promise<string> {
  const res = await fetch(`${API}/repos/${repoPath(settings)}`, { headers: headers(settings) });
  if (!res.ok) throw new Error(`GitHub check failed (${res.status}). Check the token and repo name.`);
  const json = (await res.json()) as { full_name: string; private: boolean };
  return `${json.full_name} (${json.private ? "private" : "public"})`;
}
