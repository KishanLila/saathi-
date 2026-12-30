import { getFile, putFile } from "./github";
import type { AccountFile } from "./loginCrypto";
import type { AppSettings } from "../types";

export const DEFAULT_OWNER = "KishanLila";
export const DEFAULT_REPO = "saathi-";

export async function fetchPublicAccount(owner: string, repo: string, branch = "main"): Promise<AccountFile | null> {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/sync/account.json?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Could not read the account file from the public repository.");
  const json = (await res.json()) as { content?: string };
  const text = atob((json.content || "").replace(/\n/g, ""));
  return JSON.parse(text) as AccountFile;
}

export async function saveAccountFile(settings: AppSettings, file: AccountFile): Promise<void> {
  const current = await getFile(settings, "sync/account.json");
  await putFile(settings, "sync/account.json", `${JSON.stringify(file)}\n`, "Update Saathi account", current?.sha);
}
