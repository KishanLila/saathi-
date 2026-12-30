import { useRef, useState } from "react";
import { loadAccount, saveAccount } from "../lib/account";
import { readLinkPayload, syncAccount } from "../lib/sync";
import type { AppSettings } from "../types";
import { Logo } from "./Logo";

const SYNC_TIMEOUT_MS = 60000;

export function SignInView({
  settings,
  onSettings,
  onDone,
}: {
  settings: AppSettings;
  onSettings: (next: AppSettings) => void;
  onDone: () => void;
}) {
  const [token, setToken] = useState(settings.githubToken);
  const [owner, setOwner] = useState(settings.githubOwner);
  const [repo, setRepo] = useState(settings.githubRepo);
  const [passphrase, setPassphrase] = useState(settings.resultsPassphrase);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const runId = useRef(0);

  function continueOffline() {
    saveAccount({ ...loadAccount(), localOnly: true });
    onDone();
  }

  async function withTimeout<T>(work: Promise<T>, id: number): Promise<T> {
    let timer = 0;
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error("Sign-in timed out after 60 seconds. Check the network, then retry or continue offline.")), SYNC_TIMEOUT_MS);
    });
    try {
      return await Promise.race([work, timeout]);
    } finally {
      window.clearTimeout(timer);
      if (runId.current !== id) {
        /* a newer attempt started */
      }
    }
  }

  async function signIn() {
    const next = { ...settings, githubToken: token.trim(), githubOwner: owner.trim(), githubRepo: repo.trim(), resultsPassphrase: passphrase };
    onSettings(next);
    const id = ++runId.current;
    setBusy(true);
    setFailed(false);
    setStatus("");
    setProgress("Starting first sync…");
    try {
      await withTimeout(syncAccount(next, passphrase, (message) => {
        if (runId.current === id) setProgress(message);
      }), id);
      if (runId.current !== id) return;
      const account = loadAccount();
      saveAccount({ ...account, signedIn: true, localOnly: false });
      onDone();
    } catch (err) {
      if (runId.current !== id) return;
      setFailed(true);
      setProgress("");
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      if (runId.current === id) setBusy(false);
    }
  }

  async function applyLink() {
    const id = ++runId.current;
    setBusy(true);
    setFailed(false);
    setStatus("");
    setProgress("Unlocking linked setup…");
    try {
      const parsed = await readLinkPayload(link, passphrase);
      const next = { ...settings, ...parsed, resultsPassphrase: passphrase };
      onSettings(next);
      setToken(next.githubToken || "");
      setOwner(next.githubOwner || "");
      setRepo(next.githubRepo || "");
      await withTimeout(syncAccount(next, passphrase, (message) => {
        if (runId.current === id) setProgress(message);
      }), id);
      if (runId.current !== id) return;
      saveAccount({ ...loadAccount(), signedIn: true, localOnly: false });
      onDone();
    } catch (err) {
      if (runId.current !== id) return;
      setFailed(true);
      setProgress("");
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      if (runId.current === id) setBusy(false);
    }
  }

  return (
    <div className="signin">
      <Logo name="Saathi" size={56} />
      <h1>Saathi account</h1>
      <p className="muted">One account is your GitHub repository plus a sync passphrase. Bots, chats, settings, and the vault sync as encrypted files.</p>
      <label>GitHub username<input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="KishanLila" disabled={busy} /></label>
      <label>Repository<input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="saathi-" disabled={busy} /></label>
      <label>Fine-grained token<input type="password" value={token} onChange={(e) => setToken(e.target.value)} disabled={busy} /></label>
      <label>Sync passphrase<input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} disabled={busy} /></label>
      {busy ? (
        <div className="signin-progress" role="status" aria-live="polite">
          <span className="signin-dot" />
          <strong>Signing in</strong>
          <p>{progress || "Syncing your account…"}</p>
        </div>
      ) : (
        <button className="primary" onClick={() => void signIn()}>Sign in and sync</button>
      )}
      <h2>Link with a QR payload</h2>
      <label>Paste the encrypted setup<textarea rows={3} value={link} onChange={(e) => setLink(e.target.value)} disabled={busy} /></label>
      <button onClick={() => void applyLink()} disabled={busy}>Unlock linked setup</button>
      <button onClick={continueOffline} disabled={busy}>Use this device without sync</button>
      {failed && (
        <div className="signin-recover">
          <p className="error-text">{status}</p>
          <button className="primary" onClick={() => void signIn()}>Retry</button>
          <button onClick={continueOffline}>Continue offline</button>
        </div>
      )}
      {!failed && status && <p className="hint">{status}</p>}
    </div>
  );
}
