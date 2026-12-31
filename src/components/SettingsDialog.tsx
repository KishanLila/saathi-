import { useEffect, useState } from "react";
import { listRecentRuns, testGithub } from "../lib/github";
import { GEMINI_MODELS, GROQ_MODELS, WASM_MODELS, WEBLLM_MODELS, XAI_MODELS } from "../lib/models";
import { actionsMinutes, freeQuotaPercent, loadUsage } from "../lib/usage";
import { loadVault, newVaultItem, saveVault, type VaultItem } from "../lib/vault";
import { listVoices } from "../lib/voice";
import { detectWebGpu, downloadWasm, downloadWebLlm, localReady } from "../providers/local";
import { listLocalModels } from "../providers/openai";
import { defaultSystem } from "../lib/settings";
import type { AppSettings, AskMode, LocalMode, ProviderId } from "../types";
import { AboutMeView } from "./AboutMeView";
import { Logo } from "./Logo";
import { loadAccount, saveAccount } from "../lib/account";
import { clearRememberedSession, rememberSession } from "../lib/secureSession";
import { saveAccountFile } from "../lib/accountFile";
import { sealAccount } from "../lib/loginCrypto";
import { reencryptSyncFiles } from "../lib/reencrypt";
import { makeLinkPayload, syncAccount } from "../lib/sync";
import { isDesktopApp, setAutostart } from "../lib/desktop";
import { MemoryView } from "./MemoryView";

const TABS = ["General", "Account", "Usage", "Bot", "Permissions", "Vault"] as const;

export function SettingsDialog({
  settings,
  onChange,
  onClose,
  onSignedOut,
  initialTab = "General",
}: {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onClose: () => void;
  onSignedOut?: () => void;
  initialTab?: (typeof TABS)[number];
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(initialTab);
  const [gpu, setGpu] = useState("Checking WebGPU…");
  const [progress, setProgress] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [status, setStatus] = useState("");
  const [runs, setRuns] = useState<{ created_at: string; updated_at?: string; run_started_at?: string; name: string; status: string }[]>([]);
  const [vault, setVault] = useState<VaultItem[]>([]);
  const [vaultReady, setVaultReady] = useState(false);
  const [qr, setQr] = useState("");
  const [linkText, setLinkText] = useState("");
  const [autostart, setAutostartOn] = useState(() => localStorage.getItem("saathi.autostart") === "1");
  const [signOutAsk, setSignOutAsk] = useState(false);
  const account = loadAccount();
  const usage = loadUsage();

  useEffect(() => {
    detectWebGpu().then((r) => setGpu(r.reason));
    const load = () => setVoices(listVoices());
    load();
    window.speechSynthesis?.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener("voiceschanged", load);
  }, []);

  useEffect(() => {
    if (tab !== "Usage" || !settings.githubOwner || !settings.githubRepo) return;
    void listRecentRuns(settings).then(setRuns).catch((err) => setStatus(String(err.message || err)));
  }, [tab, settings]);

  useEffect(() => {
    if (tab !== "Vault") return;
    void loadVault(settings.resultsPassphrase)
      .then((items) => {
        setVault(items);
        setVaultReady(true);
      })
      .catch(() => setStatus("Could not open the vault. Check the passphrase."));
  }, [tab, settings.resultsPassphrase]);

  function patch(partial: Partial<AppSettings>) {
    onChange({ ...settings, ...partial });
  }

  async function persistVault(next: VaultItem[]) {
    setVault(next);
    await saveVault(next, settings.resultsPassphrase);
  }

  return (
    <div className="gb-dialog-backdrop" onClick={onClose}>
      <div className="gb-dialog" role="dialog" aria-label="Saathi settings" onClick={(e) => e.stopPropagation()}>
        <header className="gb-dialog-head">
          <strong>Saathi settings</strong>
          <button onClick={onClose}>Close</button>
        </header>
        <div className="gb-dialog-body">
          <nav className="gb-dialog-tabs">
            {TABS.map((item) => (
              <button key={item} className={tab === item ? "on" : ""} title={item} onClick={() => setTab(item)}>
                <span className="tab-icon" aria-hidden="true">{item === "General" ? "⚙" : item === "Account" ? "☺" : item === "Usage" ? "◔" : item === "Bot" ? "▣" : item === "Permissions" ? "☰" : "▤"}</span>
                <span className="tab-label">{item}</span>
              </button>
            ))}
          </nav>
          <div className="gb-dialog-panel">
            {tab === "General" && (
              <>
                <h3>Appearance</h3>
                <div className="settings-card">
                <label>Theme
                  <select value={settings.theme} onChange={(e) => patch({ theme: e.target.value as AppSettings["theme"] })}>
                    <option value="system">Follow system</option>
                    <option value="pastel">Pastel</option>
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                    <option value="amoled">AMOLED black</option>
                    <option value="midnight">Midnight blue</option>
                    <option value="sunset">Sunset</option>
                    <option value="forest">Forest</option>
                  </select>
                </label>
                <label>Accent
                  <select value={settings.accentMode} onChange={(e) => patch({ accentMode: e.target.value as AppSettings["accentMode"] })}>
                    <option value="bot">Bot color</option>
                    <option value="black">Black</option>
                  </select>
                </label>
                <label>Accent colour<input type="color" value={settings.accent} onChange={(e) => patch({ accent: e.target.value })} /></label>
                <label>Answer style
                  <select value={settings.answerStyle || "auto"} onChange={(e) => patch({ answerStyle: e.target.value as AppSettings["answerStyle"] })}>
                    <option value="auto">Auto</option>
                    <option value="step">Always step by step</option>
                    <option value="normal">Normal</option>
                  </select>
                </label>
                <label>Language
                  <select value={settings.uiLang} onChange={(e) => patch({ uiLang: e.target.value as AppSettings["uiLang"] })}>
                    <option value="auto">Follow system</option>
                    <option value="en">English</option>
                    <option value="hi">हिन्दी</option>
                    <option value="gu">ગુજરાતી</option>
                  </select>
                </label>
                </div>
                <h3>Input</h3>
                <div className="settings-card">
                <label className="check"><input type="checkbox" checked={settings.spellCheck} onChange={(e) => patch({ spellCheck: e.target.checked })} /> Check spelling while typing</label>
                <label className="check"><input type="checkbox" checked={settings.sendWithCtrlEnter} onChange={(e) => patch({ sendWithCtrlEnter: e.target.checked })} /> Send with Ctrl+Enter</label>
                <label>Microphone
                  <select value={settings.voiceName} onChange={(e) => patch({ voiceName: e.target.value })}>
                    <option value="">Browser default</option>
                    {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
                  </select>
                </label>
                </div>
                <h3>Updates</h3>
                <div className="settings-card">
                <p>Saathi updates · 1.0.0</p>
                <button onClick={() => setStatus("Reload the page to pick up the latest GitHub Pages build.")}>Check for updates</button>
                <label className="check"><input type="checkbox" checked={settings.autoUpdate} onChange={(e) => patch({ autoUpdate: e.target.checked })} /> Update automatically while you're away</label>
                <button onClick={() => void navigator.clipboard.writeText("1.0.0").then(() => setStatus("Version copied."))}>Copy version</button>
                </div>
                <h3>Performance</h3>
                <div className="settings-card">
                <label className="check"><input type="checkbox" checked={settings.hardwareAcceleration} onChange={(e) => patch({ hardwareAcceleration: e.target.checked })} /> Use hardware acceleration</label>
                <p className="hint">{gpu}</p>
                {(settings.localMode === "ollama" || settings.localMode === "lmstudio") && (
                  <>
                    <label>Ollama URL<input value={settings.ollamaUrl} onChange={(e) => patch({ ollamaUrl: e.target.value })} /></label>
                    <label>LM Studio URL<input value={settings.lmstudioUrl} onChange={(e) => patch({ lmstudioUrl: e.target.value })} /></label>
                    <label>Local model name<input value={settings.localEndpointModel} onChange={(e) => patch({ localEndpointModel: e.target.value })} /></label>
                    <button onClick={() => {
                      const base = settings.localMode === "lmstudio" ? settings.lmstudioUrl : settings.ollamaUrl;
                      void listLocalModels(base).then((models) => setStatus(`Found ${models.length} model(s): ${models.slice(0, 6).join(", ")}`)).catch((err) => setStatus(String(err.message || err)));
                    }}>Test local server</button>
                  </>
                )}
                <label>Local AI mode
                  <select value={settings.localMode} onChange={(e) => patch({ localMode: e.target.value as LocalMode })}>
                    <option value="webllm">In-browser WebGPU</option>
                    <option value="wasm">In-browser CPU / WASM</option>
                    <option value="ollama">Ollama</option>
                    <option value="lmstudio">LM Studio</option>
                  </select>
                </label>
                {settings.localMode === "webllm" && <label>Model<select value={settings.localModel} onChange={(e) => patch({ localModel: e.target.value })}>{WEBLLM_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
                {settings.localMode === "wasm" && <label>CPU model<select value={settings.wasmModel} onChange={(e) => patch({ wasmModel: e.target.value })}>{WASM_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
                {(settings.localMode === "webllm" || settings.localMode === "wasm") && (
                  <button onClick={() => {
                    const run = settings.localMode === "wasm"
                      ? downloadWasm(settings.wasmModel, (p) => setProgress(`${p.text} ${Math.round(p.progress * 100)}%`))
                      : downloadWebLlm(settings.localModel, (p) => setProgress(`${p.text} ${Math.round(p.progress * 100)}%`));
                    void run.then(() => setProgress("Model is cached in this browser.")).catch((err) => setProgress(String(err.message || err)));
                  }}>Download model</button>
                )}
                <p className="hint">{progress || (localReady(settings.localMode === "wasm" ? "wasm" : "webllm", settings.localMode === "wasm" ? settings.wasmModel : settings.localModel) ? "Local model ready." : "")}</p>
                </div>
              </>
            )}
            {tab === "Account" && (
              <>
                <h3>Profile</h3>
                <label>Name<input value={settings.displayName} onChange={(e) => patch({ displayName: e.target.value })} /></label>
                <AboutMeView settings={settings} />
                <h3>Connected accounts</h3>
                <label>GitHub username<input value={settings.githubOwner} onChange={(e) => patch({ githubOwner: e.target.value })} placeholder="KishanLila" /></label>
                <label>Repository<input value={settings.githubRepo} onChange={(e) => patch({ githubRepo: e.target.value })} placeholder="saathi-" /></label>
                <label>Branch<input value={settings.githubBranch} onChange={(e) => patch({ githubBranch: e.target.value })} /></label>
                <label>Fine-grained token<input type="password" value={settings.githubToken} onChange={(e) => patch({ githubToken: e.target.value })} /></label>
                <label>Results passphrase<input type="password" value={settings.resultsPassphrase} onChange={(e) => patch({ resultsPassphrase: e.target.value })} /></label>
                <button onClick={() => testGithub(settings).then(setStatus).catch((e) => setStatus(String(e.message || e)))}>Test GitHub</button>
                <h3>Saathi account</h3>
                <p>Linked devices</p>
                {(account.devices.length ? account.devices : [{ id: account.deviceId, name: account.deviceName, kind: "web", lastSeen: account.lastSyncAt || "this device" }]).map((device) => (
                  <p key={device.id}>{device.name} · {device.kind} · {device.lastSeen}</p>
                ))}
                <p className="hint">{account.lastSyncAt ? `Last sync ${account.lastSyncAt}` : "Not synced yet."} {account.lastSyncError}</p>
                <button className="primary" onClick={() => syncAccount(settings, settings.resultsPassphrase).then(setStatus).catch((e) => setStatus(String(e.message || e)))}>Sync now</button>
                <button onClick={() => {
                  void makeLinkPayload(settings, settings.resultsPassphrase).then((payload) => {
                    setLinkText(payload);
                    setQr(`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(payload)}`);
                  }).catch((e) => setStatus(String(e.message || e)));
                }}>Link another device</button>
                {qr && <img src={qr} alt="Encrypted setup QR" width={180} height={180} />}
                {linkText && <textarea readOnly rows={3} value={linkText} />}
                <p className="hint">The QR holds the encrypted GitHub setup. The other device still needs the passphrase.</p>
                <ChangePassword settings={settings} onSettings={onChange} />
                <button onClick={() => setSignOutAsk(true)}>Sign out</button>
                {signOutAsk && (
                  <div className="card confirm-dialog">
                    <strong>Sign out?</strong>
                    <div className="row-actions">
                      <button onClick={() => setSignOutAsk(false)}>Cancel</button>
                      <button className="primary" onClick={() => {
                        saveAccount({ ...account, signedIn: false, localOnly: false });
                        void clearRememberedSession();
                        patch({ githubToken: "", resultsPassphrase: "" });
                        setSignOutAsk(false);
                        onSignedOut?.();
                      }}>Sign out</button>
                    </div>
                  </div>
                )}
              </>
            )}
            {tab === "Usage" && (
              <>
                <h3>Manage plan</h3>
                <p>Saathi runs on free tiers you control. There is no paid plan inside the app.</p>
                <h3>Usage</h3>
                <p>{freeQuotaPercent(usage)}% of the free local allowance used</p>
                {Object.entries(usage.calls).map(([provider, count]) => (
                  <p key={provider}>{provider}: {count} API call(s)</p>
                ))}
                {!Object.keys(usage.calls).length && <p className="hint">No API calls recorded in this browser yet.</p>}
                <p>GitHub Actions minutes in recent runs: {actionsMinutes(runs)}</p>
                {runs.map((run) => <p key={run.name + run.created_at}>{run.name} · {run.status}</p>)}
              </>
            )}
            {tab === "Bot" && (
              <>
                <h3>Personalization</h3>
                <div className="brand-row">
                  <Logo name={settings.botName} avatar={settings.botAvatar} size={48} />
                </div>
                <label>Bot name<input value={settings.botName} onChange={(e) => patch({ botName: e.target.value, systemPrompt: settings.systemPrompt })} /></label>
                <label className="file-btn">Change profile photo
                  <input type="file" accept="image/*" hidden onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => patch({ botAvatar: String(reader.result) });
                    reader.readAsDataURL(file);
                  }} />
                </label>
                <button onClick={() => patch({ botName: "Saathi", botAvatar: "", systemPrompt: defaultSystem("Saathi") })}>Reset to Saathi</button>
                <label>Timezone<input value={settings.timezone} onChange={(e) => patch({ timezone: e.target.value })} /></label>
                <label className="check"><input type="checkbox" checked={settings.chatHistoryRecall} onChange={(e) => patch({ chatHistoryRecall: e.target.checked })} /> Recall past chats</label>
                <MemoryView botId={settings.activeBotId} />
                <label>Provider
                  <select value={settings.provider} onChange={(e) => patch({ provider: e.target.value as ProviderId })}>
                    <option value="gemini">Google Gemini (free tier)</option>
                    <option value="groq">Groq (free)</option>
                    <option value="xai">Paid cloud API</option>
                    <option value="local">Local / downloaded AI</option>
                    <option value="demo">Demo (no key)</option>
                  </select>
                </label>
                {settings.provider === "gemini" && <label>Gemini key<input type="password" value={settings.keys.gemini} onChange={(e) => patch({ keys: { ...settings.keys, gemini: e.target.value } })} /></label>}
                {settings.provider === "gemini" && <label>Model<select value={settings.models.gemini} onChange={(e) => patch({ models: { ...settings.models, gemini: e.target.value } })}>{GEMINI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
                {settings.provider === "groq" && <label>Groq key<input type="password" value={settings.keys.groq} onChange={(e) => patch({ keys: { ...settings.keys, groq: e.target.value } })} /></label>}
                {settings.provider === "groq" && <label>Model<select value={settings.models.groq} onChange={(e) => patch({ models: { ...settings.models, groq: e.target.value } })}>{GROQ_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
                {settings.provider === "xai" && <label>Cloud API key<input type="password" value={settings.keys.xai} onChange={(e) => patch({ keys: { ...settings.keys, xai: e.target.value } })} /></label>}
                {settings.provider === "xai" && <label>Model<select value={settings.models.xai} onChange={(e) => patch({ models: { ...settings.models, xai: e.target.value } })}>{XAI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
                <label>System prompt<textarea rows={4} value={settings.systemPrompt} onChange={(e) => patch({ systemPrompt: e.target.value })} /></label>
                <label className="check"><input type="checkbox" checked={settings.helpersEnabled} onChange={(e) => patch({ helpersEnabled: e.target.checked })} /> Show roaming helpers</label>
                <label>Character size {settings.characterSize}<input type="range" min="40" max="96" step="2" value={settings.characterSize} onChange={(e) => patch({ characterSize: Number(e.target.value) })} /></label>
                <label className="check"><input type="checkbox" checked={settings.characterStay} onChange={(e) => patch({ characterStay: e.target.checked })} /> Stay still</label>
                <label className="check"><input type="checkbox" checked={settings.characterRoam} onChange={(e) => patch({ characterRoam: e.target.checked })} /> Roam near the spot where I drop it</label>
                <label className="check"><input type="checkbox" checked={settings.roamOthers} onChange={(e) => patch({ roamOthers: e.target.checked, helperCount: e.target.checked ? 5 : 1 })} /> Also show the other characters</label>
                <label className="check"><input type="checkbox" checked={settings.autoSpeak} onChange={(e) => patch({ autoSpeak: e.target.checked })} /> Speak every reply aloud</label>
                <label>Voice speed {settings.voiceRate.toFixed(1)}<input type="range" min="0.6" max="1.6" step="0.1" value={settings.voiceRate} onChange={(e) => patch({ voiceRate: Number(e.target.value) })} /></label>
                <label>Custom model id<input value={settings.customModel} onChange={(e) => patch({ customModel: e.target.value })} /></label>
                <label className="check"><input type="checkbox" checked={settings.geminiSearch} onChange={(e) => patch({ geminiSearch: e.target.checked })} /> Gemini web search grounding</label>
                <h3>Cloud computer</h3>
                <p>The bot's computer is your GitHub Actions runner, or a self-hosted Windows runner if you add one.</p>
                <p className="hint">{settings.githubOwner && settings.githubRepo ? `${settings.githubOwner}/${settings.githubRepo}` : "Add the GitHub repo on the Account tab."}</p>
                <button onClick={() => {
                  if (status !== "Click again to confirm") setStatus("Click again to confirm");
                  else setStatus("The next Actions run starts from a fresh runner and restores files from the repository.");
                }}>{status === "Click again to confirm" ? "Click again to confirm" : "Update Bot's computer"}</button>
                <button onClick={() => confirm("Reset the bot's computer? Recent unsynced runner work can be lost. Repository files stay.") && setStatus("Reset requested. Start a new Actions run to get a fresh runner.")}>Reset Bot's computer</button>
                <h3>Messaging</h3>
                <label>ntfy topic<input value={settings.connectors.ntfyTopic} onChange={(e) => patch({ connectors: { ...settings.connectors, ntfyTopic: e.target.value } })} /></label>
                <label>Telegram bot token<input type="password" value={settings.connectors.telegramBotToken} onChange={(e) => patch({ connectors: { ...settings.connectors, telegramBotToken: e.target.value } })} /></label>
                <label>Telegram chat id<input value={settings.connectors.telegramChatId} onChange={(e) => patch({ connectors: { ...settings.connectors, telegramChatId: e.target.value } })} /></label>
                <h3>Connected phones</h3>
                <label className="check"><input type="checkbox" checked={settings.overlayEnabled} onChange={(e) => patch({ overlayEnabled: e.target.checked })} /> Android overlay helpers</label>
                <a href="#/overlay-setup">Phone overlay setup</a>
                {isDesktopApp() && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={autostart}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        setAutostartOn(enabled);
                        localStorage.setItem("saathi.autostart", enabled ? "1" : "0");
                        void setAutostart(enabled);
                      }}
                    /> Start Saathi when Windows logs in
                  </label>
                )}
                <h3>Import memory</h3>
                <button onClick={() => {
                  const text = prompt("Import memory to Saathi");
                  if (text?.trim()) setStatus("Open About me and choose Add to memory after you confirm the note.");
                }}>Import</button>
                <p className="hint">Import memory to Saathi. Confirm the note before it is added.</p>
              </>
            )}
            {tab === "Permissions" && (
              <>
                <h3>Approvals</h3>
                <h3>Custom rules</h3>
                <p className="hint">Add a rule when an action should always ask, or run without asking.</p>
                <label>Review mode
                  <select value={settings.permissions.reviewMode} onChange={(e) => patch({ permissions: { ...settings.permissions, reviewMode: e.target.value as "auto" | "everything" } })}>
                    <option value="auto">Auto-review</option>
                    <option value="everything">Run Everything</option>
                  </select>
                </label>
                <h3>Ask first</h3>
                <p>Send drafts, background browser, shell on the runner, and any trade always ask unless you change the rows below. Trades always ask.</p>
                <h3>Never ask</h3>
                <label>Send drafts
                  <select value={settings.permissions.sendDrafts} onChange={(e) => patch({ permissions: { ...settings.permissions, sendDrafts: e.target.value as "ask" | "never" } })}>
                    <option value="ask">Ask first</option>
                    <option value="never">Never send</option>
                  </select>
                </label>
                <label>Background browser
                  <select value={settings.permissions.backgroundBrowser} onChange={(e) => patch({ permissions: { ...settings.permissions, backgroundBrowser: e.target.value as AskMode } })}>
                    <option value="allow">Always allow</option>
                    <option value="ask">Ask every time</option>
                    <option value="never">Never allow</option>
                  </select>
                </label>
                <label>Shell on runner
                  <select value={settings.permissions.shellOnRunner} onChange={(e) => patch({ permissions: { ...settings.permissions, shellOnRunner: e.target.value as AskMode } })}>
                    <option value="allow">Always allow</option>
                    <option value="ask">Ask every time</option>
                    <option value="never">Never allow</option>
                  </select>
                </label>
                <p>Trades: always ask. Saathi does not place a trade on its own.</p>
                <h3>Network</h3>
                <p className="hint">Browser calls go out from this device. Background pages run on the GitHub Actions computer.</p>
                <h3>Sign-in and purchases</h3>
                <p>Saathi never completes a login, OTP, CAPTCHA, or purchase for you.</p>
                <h3>This computer</h3>
                <label>Open files and run tasks here
                  <select value={settings.permissions.shellOnRunner} onChange={(e) => patch({ permissions: { ...settings.permissions, shellOnRunner: e.target.value as AskMode } })}>
                    <option value="allow">Always allow</option>
                    <option value="ask">Ask every time</option>
                    <option value="never">Never allow</option>
                  </select>
                </label>
                <h3>Devices</h3>
                <p>This browser · GitHub Actions runner{settings.overlayEnabled ? " · Android phone overlay" : ""}</p>
              </>
            )}
            {tab === "Vault" && (
              <>
                <h3>Vault</h3>
                <p className="hint">Logins and keys are encrypted in this browser. Set a results passphrase on Account for a stronger lock.</p>
                <button className="primary" onClick={() => void persistVault([newVaultItem(), ...vault])}>Add item</button>
                {vaultReady && vault.map((item) => (
                  <div key={item.id} className="card">
                    <input value={item.title} onChange={(e) => void persistVault(vault.map((row) => row.id === item.id ? { ...row, title: e.target.value } : row))} />
                    <input value={item.username} placeholder="Username" onChange={(e) => void persistVault(vault.map((row) => row.id === item.id ? { ...row, username: e.target.value } : row))} />
                    <input type="password" value={item.secret} placeholder="Secret" onChange={(e) => void persistVault(vault.map((row) => row.id === item.id ? { ...row, secret: e.target.value } : row))} />
                    <button onClick={() => void persistVault(vault.filter((row) => row.id !== item.id))}>Delete</button>
                  </div>
                ))}
              </>
            )}
            <p className="hint">{status}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChangePassword({ settings, onSettings }: { settings: AppSettings; onSettings: (next: AppSettings) => void }) {
  const [email, setEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [status, setStatus] = useState("");
  return (
    <div className="card">
      <strong>Change password</strong>
      <label>Login ID (email)<input value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Current password<input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
      <label>New password<input type="password" value={next} onChange={(e) => setNext(e.target.value)} /></label>
      <button onClick={() => {
        void (async () => {
          try {
            if (current !== settings.resultsPassphrase) throw new Error("Current password does not match.");
            if (next.length < 10) throw new Error("Use a strong unique password of at least 10 characters.");
            const bundle = {
              githubOwner: settings.githubOwner,
              githubRepo: settings.githubRepo,
              githubBranch: settings.githubBranch,
              githubToken: settings.githubToken,
              syncPassphrase: next,
            };
            await reencryptSyncFiles(settings, current, next);
            const file = await sealAccount(email, next, bundle);
            const updated = { ...settings, resultsPassphrase: next };
            await saveAccountFile(updated, file);
            await rememberSession(bundle);
            onSettings(updated);
            setStatus("Password changed.");
          } catch (err) {
            setStatus(err instanceof Error ? err.message : String(err));
          }
        })();
      }}>Save new password</button>
      {status && <p className="hint">{status}</p>}
    </div>
  );
}
