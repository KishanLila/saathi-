const TOKEN_KEY = "lumen.google.token";

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/drive.readonly",
].join(" ");

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

export function getGoogleToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (Date.now() > parsed.expiresAt - 30_000) return null;
    return parsed.accessToken;
  } catch {
    return null;
  }
}

function saveToken(accessToken: string, expiresIn = 3600): void {
  const stored: StoredToken = { accessToken, expiresAt: Date.now() + expiresIn * 1000 };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(stored));
}

export function clearGoogleToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-gis]");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.gis = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Google sign-in."));
    document.head.appendChild(script);
  });
}

export async function connectGoogle(clientId: string): Promise<string> {
  if (!clientId.trim()) throw new Error("Add your Google OAuth client ID in Connectors.");
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: GOOGLE_SCOPES,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error || "Google sign-in was cancelled."));
          return;
        }
        saveToken(response.access_token, response.expires_in || 3600);
        resolve(response.access_token);
      },
    });
    client.requestAccessToken({ prompt: "consent" });
  });
}

export async function googleFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getGoogleToken();
  if (!token) throw new Error("Connect Google in the Connectors screen first.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { ...init, headers });
}
