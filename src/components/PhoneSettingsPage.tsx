import { useEffect, useState } from "react";
import { loadAccount, saveAccount } from "../lib/account";
import { saveAccountFile } from "../lib/accountFile";
import { sealAccount } from "../lib/loginCrypto";
import { reencryptSyncFiles } from "../lib/reencrypt";
import { clearRememberedSession, rememberSession } from "../lib/secureSession";
import { loadVault, newVaultItem, saveVault, type VaultItem } from "../lib/vault";
import { freeQuotaPercent, loadUsage } from "../lib/usage";
import { GEMINI_MODELS, GROQ_MODELS } from "../lib/models";
import { HELPERS } from "../mascots/cast";
import { CONNECTOR_CARDS } from "../connectors/registry";
import type { AppSettings } from "../types";
import { MemoryView } from "./MemoryView";

const TITLES: Record<string, string> = {
  keys: "AI keys",
  account: "Account",
  usage: "Usage",
  notifications: "Notifications",
  appearance: "Appearance",
  language: "Language",
  answers: "Answer style",
  vault: "Vault",
  plugins: "Connect apps",
  texting: "Texting",
  timezone: "Time zone",
  devices: "Manage devices",
  memory: "Import memory",
  passkeys: "Passkeys",
  computer: "Bot's computer",
  characters: "Characters",
};

export function PhoneSettingsPage({
  page,
  settings,
  onChange,
  onBack,
  onSignedOut,
}: {
  page: string;
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onBack: () => void;
  onSignedOut: () => void;
}) {
  const [vault, setVault] = useState<VaultItem[]>([]);
  const [email, setEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [nextPass, setNextPass] = useState("");
  const [status, setStatus] = useState("");
  const account = loadAccount();

  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      target?.scrollIntoView?.({ block: "center", behavior: "smooth" });
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);

  useEffect(() => {
    if (page !== "vault") return;
    void loadVault(settings.resultsPassphrase).then(setVault).catch(() => setStatus("Could not open the vault."));
  }, [page, settings.resultsPassphrase]);

  function patch(partial: Partial<AppSettings>) {
    onChange({ ...settings, ...partial });
  }

  return (
    <div className="phone-sheet settings-subpage">
      <header className="settings-subhead">
        <button className="round-btn" onClick={onBack} aria-label="Back">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 5 8 12l7 7" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <h1>{TITLES[page] || "Settings"}</h1>
      </header>

      {page === "keys" && (
        <div className="settings-card settings-form">
          {([["gemini", "Google Gemini"], ["groq", "Groq"], ["xai", "Paid cloud API"], ["local", "Local AI"], ["demo", "Demo"]] as const).map(([id, label]) => (
            <button key={id} className="settings-row option-row" onClick={() => patch({ provider: id })}>
              <span>{label}</span>
              {settings.provider === id && <span className="row-value">✓</span>}
            </button>
          ))}
          <label>Gemini key<input type="password" value={settings.keys.gemini} onChange={(e) => patch({ keys: { ...settings.keys, gemini: e.target.value } })} /></label>
          {GEMINI_MODELS.map((model) => (
            <button key={model.id} className="settings-row option-row" onClick={() => patch({ models: { ...settings.models, gemini: model.id } })}>
              <span>{model.label}</span>
              {settings.models.gemini === model.id && <span className="row-value">✓</span>}
            </button>
          ))}
          <label>Groq key<input type="password" value={settings.keys.groq} onChange={(e) => patch({ keys: { ...settings.keys, groq: e.target.value } })} /></label>
          {GROQ_MODELS.map((model) => (
            <button key={model.id} className="settings-row option-row" onClick={() => patch({ models: { ...settings.models, groq: model.id } })}>
              <span>{model.label}</span>
              {settings.models.groq === model.id && <span className="row-value">✓</span>}
            </button>
          ))}
        </div>
      )}

      {page === "account" && (
        <>
          <div className="settings-card settings-form">
            <label>Name<input value={settings.displayName} onChange={(e) => patch({ displayName: e.target.value })} /></label>
            <label>Login email<input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Used only to change the password" /></label>
            <label>Current password<input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
            <label>New password<input type="password" value={nextPass} onChange={(e) => setNextPass(e.target.value)} /></label>
            <button className="settings-action" onClick={() => {
              void (async () => {
                try {
                  if (current !== settings.resultsPassphrase) throw new Error("Current password does not match.");
                  if (nextPass.length < 10) throw new Error("Use a strong unique password of at least 10 characters.");
                  const bundle = {
                    githubOwner: settings.githubOwner,
                    githubRepo: settings.githubRepo,
                    githubBranch: settings.githubBranch,
                    githubToken: settings.githubToken,
                    syncPassphrase: nextPass,
                  };
                  await reencryptSyncFiles(settings, current, nextPass);
                  const file = await sealAccount(email, nextPass, bundle);
                  const updated = { ...settings, resultsPassphrase: nextPass };
                  await saveAccountFile(updated, file);
                  await rememberSession(bundle);
                  onChange(updated);
                  setStatus("Password changed.");
                } catch (err) {
                  setStatus(err instanceof Error ? err.message : String(err));
                }
              })();
            }}>Change password</button>
          </div>
          <p className="settings-kicker">Linked devices</p>
          <div className="settings-card">
            {(account.devices.length ? account.devices : [{ id: account.deviceId, name: account.deviceName, kind: "web", lastSeen: "This device" }]).map((device) => (
              <div key={device.id} className="settings-row">
                <span>
                  <strong>{device.name}</strong>
                  <em>{device.kind} · {device.lastSeen}</em>
                </span>
              </div>
            ))}
          </div>
          <button className="settings-action" onClick={() => {
            saveAccount({ ...account, signedIn: false, localOnly: false });
            void clearRememberedSession();
            onChange({ ...settings, githubToken: "", resultsPassphrase: "" });
            onSignedOut();
          }}>Sign out</button>
        </>
      )}

      {page === "usage" && (
        <div className="settings-card">
          <div className="settings-row"><span>Free allowance</span><span className="row-value">{freeQuotaPercent(loadUsage())}%</span></div>
          {Object.entries(loadUsage().calls).map(([provider, count]) => (
            <div key={provider} className="settings-row"><span>{provider}</span><span className="row-value">{count}</span></div>
          ))}
        </div>
      )}

      {page === "notifications" && (
        <div className="settings-card">
          <div className="settings-row">
            <span><strong>Notifications</strong><em>Reminders and routine results</em></span>
            <button className={`pill-switch ${settings.notificationsOn ? "on" : ""}`} aria-label="Notifications" onClick={() => patch({ notificationsOn: !settings.notificationsOn })} />
          </div>
        </div>
      )}

      {page === "appearance" && (
        <div className="settings-card settings-form">
          {([["system", "System"], ["pastel", "Pastel"], ["dark", "Dark"], ["light", "Light"], ["amoled", "AMOLED"], ["midnight", "Midnight"], ["sunset", "Sunset"], ["forest", "Forest"]] as const).map(([id, label]) => (
            <button key={id} className="settings-row option-row" onClick={() => patch({ theme: id })}>
              <span>{label}</span>
              {settings.theme === id && <span className="row-value">✓</span>}
            </button>
          ))}
          {([["bot", "Bot color"], ["black", "Black"]] as const).map(([id, label]) => (
            <button key={id} className="settings-row option-row" onClick={() => patch({ accentMode: id })}>
              <span>{label}</span>
              {settings.accentMode === id && <span className="row-value">✓</span>}
            </button>
          ))}
          <label>Character size {settings.characterSize}
            <input type="range" min="40" max="96" step="2" value={settings.characterSize} onChange={(e) => patch({ characterSize: Number(e.target.value) })} />
          </label>
        </div>
      )}

      {page === "answers" && (
        <div className="settings-card">
          {([["auto", "Auto"], ["step", "Always step by step"], ["normal", "Normal"]] as const).map(([id, label]) => (
            <button key={id} className="settings-row" onClick={() => patch({ answerStyle: id })}>
              <span>{label}</span>
              {settings.answerStyle === id && <span className="row-value">On</span>}
            </button>
          ))}
          <p className="hint">Auto uses a guide for how-to, fix, setup, and process questions. Simple questions stay short.</p>
        </div>
      )}

      {page === "language" && (
        <div className="settings-card">
          {([["auto", "System"], ["en", "English"], ["hi", "हिन्दी"], ["gu", "ગુજરાતી"]] as const).map(([id, label]) => (
            <button key={id} className="settings-row" onClick={() => patch({ uiLang: id })}>
              <span>{label}</span>
              {settings.uiLang === id && <span className="row-value">On</span>}
            </button>
          ))}
        </div>
      )}

      {page === "vault" && (
        <div className="settings-card">
          {vault.map((item) => (
            <div key={item.id} className="settings-row">
              <span><strong>{item.title || "Untitled"}</strong><em>{item.username || "No username"}</em></span>
            </div>
          ))}
          <button className="settings-row" onClick={() => {
            const next = [newVaultItem(), ...vault];
            setVault(next);
            void saveVault(next, settings.resultsPassphrase);
          }}>Add item</button>
        </div>
      )}

      {page === "plugins" && (
        <div className="settings-card">
          {CONNECTOR_CARDS.map((card) => (
            <div key={card.id} className="settings-row">
              <span><strong>{card.name}</strong><em>{card.note}</em></span>
              <button className={`pill-switch ${settings.connectors[card.id as keyof AppSettings["connectors"]] ? "on" : ""}`} aria-label={card.name} onClick={() => patch({ connectors: { ...settings.connectors, [card.id]: !settings.connectors[card.id as keyof AppSettings["connectors"]] } })} />
            </div>
          ))}
        </div>
      )}

      {page === "texting" && (
        <div className="settings-card settings-form">
          <p className="settings-help">Message your main bot from Telegram. The token stays on this device.</p>
          <label>Telegram bot token<input type="password" value={settings.connectors.telegramBotToken} onChange={(e) => patch({ connectors: { ...settings.connectors, telegramBotToken: e.target.value } })} /></label>
          <label>Telegram chat id<input value={settings.connectors.telegramChatId} onChange={(e) => patch({ connectors: { ...settings.connectors, telegramChatId: e.target.value } })} /></label>
        </div>
      )}

      {page === "timezone" && (
        <div className="settings-card settings-form">
          <label>Time zone<input value={settings.timezone} onChange={(e) => patch({ timezone: e.target.value })} /></label>
        </div>
      )}

      {page === "devices" && (
        <div className="settings-card">
          {(account.devices.length ? account.devices : [{ id: account.deviceId, name: account.deviceName, kind: "web", lastSeen: "This device" }]).map((device) => (
            <div key={device.id} className="settings-row">
              <span><strong>{device.name}</strong><em>{device.kind}</em></span>
            </div>
          ))}
        </div>
      )}

      {page === "memory" && (
        <div className="settings-card settings-form">
          <MemoryView botId={settings.activeBotId} />
        </div>
      )}

      {page === "passkeys" && (
        <div className="settings-card">
          <div className="settings-row">
            <span><strong>Biometric app lock</strong><em>Approve with fingerprint, face, or screen lock</em></span>
            <button className={`pill-switch ${settings.appLock ? "on" : ""}`} aria-label="App lock" onClick={() => patch({ appLock: !settings.appLock })} />
          </div>
        </div>
      )}

      {page === "computer" && (
        <div className="settings-card">
          <div className="settings-row"><span><strong>Bot's computer</strong><em>GitHub Actions runs background jobs</em></span><span className="row-value">{settings.githubRepo || "saathi-"}</span></div>
          <div className="settings-row"><span>Repository</span><span className="row-value">{settings.githubOwner}/{settings.githubRepo}</span></div>
        </div>
      )}

      {page === "characters" && (
        <div className="settings-card">
          {HELPERS.map((helper) => (
            <button key={helper.id} className="settings-row" onClick={() => patch({ activeHelper: helper.id })}>
              <span><strong>{helper.name}</strong><em>{helper.personality}</em></span>
              {settings.activeHelper === helper.id && <span className="row-value">Active</span>}
            </button>
          ))}
        </div>
      )}

      {status && <p className="hint">{status}</p>}
    </div>
  );
}
