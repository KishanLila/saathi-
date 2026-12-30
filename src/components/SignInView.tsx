import { useEffect, useRef, useState } from "react";
import { loadAccount, saveAccount } from "../lib/account";
import { DEFAULT_OWNER, DEFAULT_REPO, fetchPublicAccount, saveAccountFile } from "../lib/accountFile";
import { openAccount, sealAccount, type AccountBundle } from "../lib/loginCrypto";
import { reencryptSyncFiles, syncFilesNeedOldPassphrase } from "../lib/reencrypt";
import { rememberSession } from "../lib/secureSession";
import { syncAccount } from "../lib/sync";
import type { AppSettings } from "../types";
import { Logo } from "./Logo";

const FAIL_KEY = "saathi.login.fail.v1";

function failState(): { count: number; until: number } {
  try {
    return JSON.parse(sessionStorage.getItem(FAIL_KEY) || "") as { count: number; until: number };
  } catch {
    return { count: 0, until: 0 };
  }
}

function noteFailure(): number {
  const prev = failState();
  const count = prev.count + 1;
  const wait = Math.min(30000, 1000 * 2 ** Math.min(count - 1, 5));
  sessionStorage.setItem(FAIL_KEY, JSON.stringify({ count, until: Date.now() + wait }));
  return wait;
}

export function SignInView({
  settings,
  onSettings,
  onDone,
}: {
  settings: AppSettings;
  onSettings: (next: AppSettings) => void;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"signin" | "create" | "advanced" | "migrate">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [owner, setOwner] = useState(settings.githubOwner || DEFAULT_OWNER);
  const [repo, setRepo] = useState(settings.githubRepo || DEFAULT_REPO);
  const [token, setToken] = useState("");
  const [oldPass, setOldPass] = useState("");
  const [remember, setRemember] = useState(true);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [waitMs, setWaitMs] = useState(0);
  const pending = useRef<AppSettings | null>(null);

  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, failState().until - Date.now());
      setWaitMs(left);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    void fetchPublicAccount(owner || DEFAULT_OWNER, repo || DEFAULT_REPO).then((file) => {
      if (!file) setMode("create");
    }).catch(() => undefined);
  }, [owner, repo]);

  function applyBundle(bundle: AccountBundle): AppSettings {
    return {
      ...settings,
      githubOwner: bundle.githubOwner,
      githubRepo: bundle.githubRepo,
      githubBranch: bundle.githubBranch || "main",
      githubToken: bundle.githubToken,
      resultsPassphrase: bundle.syncPassphrase,
    };
  }

  async function finish(next: AppSettings, bundle: AccountBundle) {
    onSettings(next);
    if (remember) await rememberSession(bundle);
    const needsOld = await syncFilesNeedOldPassphrase(next, next.resultsPassphrase);
    if (needsOld) {
      pending.current = next;
      setMode("migrate");
      setBusy(false);
      setProgress("");
      return;
    }
    await syncAccount(next, next.resultsPassphrase, setProgress);
    saveAccount({ ...loadAccount(), signedIn: true, localOnly: false });
    sessionStorage.removeItem(FAIL_KEY);
    onDone();
  }

  async function signIn() {
    if (Date.now() < failState().until) return;
    setBusy(true);
    setStatus("");
    setProgress("Checking login…");
    try {
      const file = await fetchPublicAccount(owner.trim() || DEFAULT_OWNER, repo.trim() || DEFAULT_REPO);
      if (!file) {
        setMode("create");
        throw new Error("No account file yet. Create the account on this device first.");
      }
      const bundle = await openAccount(file, email, password);
      await finish(applyBundle(bundle), bundle);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const wrong = /Incorrect login ID or password/.test(message);
      if (wrong) noteFailure();
      setStatus(wrong ? "Incorrect login ID or password" : message);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function createAccount() {
    if (password.length < 10) {
      setStatus("Use a strong unique password of at least 10 characters.");
      return;
    }
    if (password !== confirm) {
      setStatus("The two passwords do not match.");
      return;
    }
    if (!email.includes("@") || !token.trim()) {
      setStatus("Enter the login email, password, and GitHub token.");
      return;
    }
    setBusy(true);
    setStatus("");
    setProgress("Creating the encrypted account…");
    try {
      const bundle: AccountBundle = {
        githubOwner: owner.trim() || DEFAULT_OWNER,
        githubRepo: repo.trim() || DEFAULT_REPO,
        githubBranch: settings.githubBranch || "main",
        githubToken: token.trim(),
        syncPassphrase: password,
      };
      const next = applyBundle(bundle);
      const file = await sealAccount(email, password, bundle);
      await saveAccountFile(next, file);
      await finish(next, bundle);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function migrate() {
    const next = pending.current;
    if (!next) return;
    setBusy(true);
    setStatus("");
    setProgress("Re-encrypting sync files…");
    try {
      await reencryptSyncFiles(next, oldPass, next.resultsPassphrase);
      await syncAccount(next, next.resultsPassphrase, setProgress);
      saveAccount({ ...loadAccount(), signedIn: true, localOnly: false });
      onDone();
    } catch {
      setStatus("That old sync passphrase did not open the existing files.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function advancedSignIn() {
    setBusy(true);
    setStatus("");
    setProgress("Starting sync…");
    try {
      const next = { ...settings, githubOwner: owner.trim(), githubRepo: repo.trim(), githubToken: token.trim(), resultsPassphrase: password };
      onSettings(next);
      await syncAccount(next, password, setProgress);
      saveAccount({ ...loadAccount(), signedIn: true, localOnly: false });
      onDone();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  const blocked = busy || waitMs > 0;

  return (
    <div className="signin">
      <Logo name="Saathi" size={56} />
      <h1>{mode === "create" ? "Create account" : mode === "migrate" ? "Old sync passphrase" : "Sign in"}</h1>
      {mode === "signin" && <p className="muted">Use the login ID and password from any device.</p>}
      {mode === "create" && (
        <p className="warn-text">This repository is public. The account file is encrypted, so use a strong unique password that you do not use anywhere else.</p>
      )}
      {mode === "migrate" && <p className="muted">Existing sync files were locked with the old sync passphrase. Enter it once so Saathi can lock them with your new password.</p>}

      {mode !== "migrate" && mode !== "advanced" && (
        <>
          <label>Login ID (email)<input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" disabled={busy} /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "create" ? "new-password" : "current-password"} disabled={busy} /></label>
        </>
      )}
      {mode === "create" && (
        <>
          <label>Confirm password<input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={busy} /></label>
          <label>GitHub username<input value={owner} onChange={(e) => setOwner(e.target.value)} disabled={busy} /></label>
          <label>Repository<input value={repo} onChange={(e) => setRepo(e.target.value)} disabled={busy} /></label>
          <label>Fine-grained token<input type="password" value={token} onChange={(e) => setToken(e.target.value)} disabled={busy} /></label>
        </>
      )}
      {mode === "migrate" && (
        <label>Old sync passphrase<input type="password" value={oldPass} onChange={(e) => setOldPass(e.target.value)} disabled={busy} /></label>
      )}
      {mode === "advanced" && (
        <>
          <label>GitHub username<input value={owner} onChange={(e) => setOwner(e.target.value)} disabled={busy} /></label>
          <label>Repository<input value={repo} onChange={(e) => setRepo(e.target.value)} disabled={busy} /></label>
          <label>Fine-grained token<input type="password" value={token} onChange={(e) => setToken(e.target.value)} disabled={busy} /></label>
          <label>Sync passphrase<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} /></label>
        </>
      )}

      {mode !== "migrate" && mode !== "advanced" && (
        <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me on this device</label>
      )}

      {busy && <div className="signin-progress" role="status"><span className="signin-dot" /><strong>{progress || "Working…"}</strong></div>}
      {status && <p className="error-text">{status}</p>}
      {waitMs > 0 && <p className="hint">Too many attempts. Try again in {Math.ceil(waitMs / 1000)} seconds.</p>}

      {mode === "signin" && <button className="primary" disabled={blocked} onClick={() => void signIn()}>Sign in</button>}
      {mode === "create" && <button className="primary" disabled={busy} onClick={() => void createAccount()}>Create account</button>}
      {mode === "migrate" && <button className="primary" disabled={busy} onClick={() => void migrate()}>Unlock and continue</button>}
      {mode === "advanced" && <button className="primary" disabled={busy} onClick={() => void advancedSignIn()}>Sign in with token</button>}

      <div className="signin-links">
        {mode !== "create" && <button onClick={() => { setMode("create"); setStatus(""); }}>Create account</button>}
        {mode !== "signin" && <button onClick={() => { setMode("signin"); setStatus(""); }}>Sign in</button>}
        <button onClick={() => { setMode("advanced"); setStatus(""); }}>Advanced</button>
      </div>
      <button onClick={() => { saveAccount({ ...loadAccount(), localOnly: true }); onDone(); }}>Use this device without sync</button>
    </div>
  );
}
