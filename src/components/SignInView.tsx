import { useState } from "react";
import { loadAccount, saveAccount } from "../lib/account";
import { readLinkPayload, syncAccount } from "../lib/sync";
import type { AppSettings } from "../types";
import { Logo } from "./Logo";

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

  async function signIn() {
    const next = { ...settings, githubToken: token.trim(), githubOwner: owner.trim(), githubRepo: repo.trim(), resultsPassphrase: passphrase };
    onSettings(next);
    try {
      await syncAccount(next, passphrase);
      const account = loadAccount();
      saveAccount({ ...account, signedIn: true, localOnly: false });
      onDone();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  async function applyLink() {
    try {
      const parsed = await readLinkPayload(link, passphrase);
      const next = { ...settings, ...parsed, resultsPassphrase: passphrase };
      onSettings(next);
      setToken(next.githubToken);
      setOwner(next.githubOwner);
      setRepo(next.githubRepo);
      await syncAccount(next, passphrase);
      saveAccount({ ...loadAccount(), signedIn: true, localOnly: false });
      onDone();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="signin">
      <Logo name="Saathi" size={56} />
      <h1>Saathi account</h1>
      <p className="muted">One account is your GitHub repository plus a sync passphrase. Bots, chats, settings, and the vault sync as encrypted files.</p>
      <label>GitHub username<input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="KishanLila" /></label>
      <label>Repository<input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="saathi-" /></label>
      <label>Fine-grained token<input type="password" value={token} onChange={(e) => setToken(e.target.value)} /></label>
      <label>Sync passphrase<input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} /></label>
      <button className="primary" onClick={() => void signIn()}>Sign in and sync</button>
      <h2>Link with a QR payload</h2>
      <label>Paste the encrypted setup<textarea rows={3} value={link} onChange={(e) => setLink(e.target.value)} /></label>
      <button onClick={() => void applyLink()}>Unlock linked setup</button>
      <button
        onClick={() => {
          saveAccount({ ...loadAccount(), localOnly: true });
          onDone();
        }}
      >
        Use this device without sync
      </button>
      <p className="hint">{status}</p>
    </div>
  );
}
