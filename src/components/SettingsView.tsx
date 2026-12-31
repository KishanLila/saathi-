import { useEffect, useState } from "react";
import { testGithub } from "../lib/github";
import { GEMINI_MODELS, GROQ_MODELS, WASM_MODELS, WEBLLM_MODELS, XAI_MODELS } from "../lib/models";
import { listVoices } from "../lib/voice";
import { detectWebGpu, downloadWasm, downloadWebLlm, localReady } from "../providers/local";
import { listLocalModels } from "../providers/openai";
import { t } from "../lib/i18n";
import { defaultSystem } from "../lib/settings";
import { Logo } from "./Logo";
import type { AppSettings, LocalMode, ProviderId } from "../types";

export function SettingsView({ settings, onChange }: { settings: AppSettings; onChange: (next: AppSettings) => void }) {
  const [gpu, setGpu] = useState("Checking WebGPU…");
  const [progress, setProgress] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    detectWebGpu().then((r) => setGpu(r.reason));
    const load = () => setVoices(listVoices());
    load();
    window.speechSynthesis?.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener("voiceschanged", load);
  }, []);

  function patch(partial: Partial<AppSettings>) {
    onChange({ ...settings, ...partial });
  }

  async function downloadLocal() {
    try {
      if (settings.localMode === "wasm") {
        await downloadWasm(settings.wasmModel, (p) => setProgress(`${p.text} ${Math.round(p.progress * 100)}%`));
      } else {
        const info = await detectWebGpu();
        if (!info.ok) {
          setProgress(info.reason);
          return;
        }
        await downloadWebLlm(settings.localModel, (p) => setProgress(`${p.text} ${Math.round(p.progress * 100)}%`));
      }
      setProgress("Model is cached in this browser.");
    } catch (err) {
      setProgress(err instanceof Error ? err.message : String(err));
    }
  }

  async function probeLocal() {
    try {
      const base = settings.localMode === "lmstudio" ? settings.lmstudioUrl : settings.ollamaUrl;
      const models = await listLocalModels(base);
      if (models[0] && !settings.localEndpointModel) patch({ localEndpointModel: models[0] });
      setStatus(`Found ${models.length} model(s): ${models.slice(0, 6).join(", ")}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "settings")}</h1>
      <p className="muted">{t(settings.uiLang, "keysStay")}</p>

      <section className="card">
        <h2>You</h2>
        <label>Name<input value={settings.displayName} onChange={(e) => patch({ displayName: e.target.value })} /></label>
        <p className="hint">More personal details live on About me.</p>
        <a href="#/about">Open About me</a>
      </section>

      <section className="card">
        <h2>Bot name and icon</h2>
        <div className="brand-row">
          <Logo name={settings.botName} avatar={settings.botAvatar} size={48} />
          <p className="muted">Helpers keep their own names. This name is used in the app and in the assistant prompt.</p>
        </div>
        <label>Bot name
          <input
            value={settings.botName}
            onChange={(e) => {
              const botName = e.target.value;
              const previous = settings.botName || "Saathi";
              const systemPrompt = settings.systemPrompt.startsWith(`You are ${previous}`)
                ? settings.systemPrompt.replace(`You are ${previous}`, `You are ${botName || "Saathi"}`)
                : settings.systemPrompt;
              patch({ botName, systemPrompt });
            }}
          />
        </label>
        <label className="file-btn">
          Upload icon
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => patch({ botAvatar: String(reader.result) });
              reader.readAsDataURL(file);
            }}
          />
        </label>
        {settings.botAvatar && <button onClick={() => patch({ botAvatar: "" })}>Use default logo</button>}
        <button onClick={() => patch({ botName: "Saathi", botAvatar: "", systemPrompt: defaultSystem("Saathi") })}>Reset to Saathi</button>
      </section>

      <section className="card">
        <h2>AI provider</h2>
        <label>
          Provider
          <select value={settings.provider} onChange={(e) => patch({ provider: e.target.value as ProviderId })}>
            <option value="gemini">Google Gemini (free tier)</option>
            <option value="groq">Groq (free)</option>
            <option value="xai">Paid cloud API</option>
            <option value="local">Local / downloaded AI</option>
            <option value="demo">Demo (no key)</option>
          </select>
        </label>
        {settings.provider === "gemini" && (
          <>
            <label>Gemini key<input type="password" value={settings.keys.gemini} onChange={(e) => patch({ keys: { ...settings.keys, gemini: e.target.value } })} /></label>
            <label>Model<select value={settings.models.gemini} onChange={(e) => patch({ models: { ...settings.models, gemini: e.target.value } })}>{GEMINI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
            <label className="check"><input type="checkbox" checked={settings.geminiSearch} onChange={(e) => patch({ geminiSearch: e.target.checked })} /> Gemini web search grounding (paid tier; free tier often cannot search)</label>
          </>
        )}
        {settings.provider === "groq" && (
          <>
            <label>Groq key<input type="password" value={settings.keys.groq} onChange={(e) => patch({ keys: { ...settings.keys, groq: e.target.value } })} /></label>
            <label>Model<select value={settings.models.groq} onChange={(e) => patch({ models: { ...settings.models, groq: e.target.value } })}>{GROQ_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
            <p className="hint">Llama chat models are no longer on Groq’s free plan. Free chat models are GPT-OSS and Qwen. Qwen can read images.</p>
          </>
        )}
        {settings.provider === "xai" && (
          <>
            <label>Cloud API key<input type="password" value={settings.keys.xai} onChange={(e) => patch({ keys: { ...settings.keys, xai: e.target.value } })} /></label>
            <label>Model<select value={settings.models.xai} onChange={(e) => patch({ models: { ...settings.models, xai: e.target.value } })}>{XAI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
          </>
        )}
        <label>Custom model id (optional)<input value={settings.customModel} onChange={(e) => patch({ customModel: e.target.value })} placeholder="Leave blank to use the dropdown" /></label>
      </section>

      <section className="card">
        <h2>Local AI</h2>
        <p className="hint">{gpu}</p>
        <label>
          Local mode
          <select value={settings.localMode} onChange={(e) => patch({ localMode: e.target.value as LocalMode, provider: "local" })}>
            <option value="webllm">In-browser WebGPU (WebLLM)</option>
            <option value="wasm">In-browser CPU / WASM (transformers.js)</option>
            <option value="ollama">Ollama on your PC</option>
            <option value="lmstudio">LM Studio on your PC</option>
          </select>
        </label>
        {settings.localMode === "webllm" && (
          <label>Model<select value={settings.localModel} onChange={(e) => patch({ localModel: e.target.value })}>{WEBLLM_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label} · {m.size} · VRAM {m.vram}</option>)}</select></label>
        )}
        {settings.localMode === "webllm" && <p className="hint">{t(settings.uiLang, "localLangNote")}</p>}
        {settings.localMode === "wasm" && (
          <label>CPU model<select value={settings.wasmModel} onChange={(e) => patch({ wasmModel: e.target.value })}>{WASM_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label} · {m.size}</option>)}</select></label>
        )}
        {settings.localMode === "wasm" && <p className="hint">{t(settings.uiLang, "wasmLangNote")}</p>}
        {(settings.localMode === "webllm" || settings.localMode === "wasm") && (
          <>
            <button className="primary" onClick={() => void downloadLocal()}>Download model</button>
            <p className="hint">{progress || (localReady(settings.localMode === "wasm" ? "wasm" : "webllm", settings.localMode === "wasm" ? settings.wasmModel : settings.localModel) ? "Ready offline." : "Not downloaded yet.")}</p>
          </>
        )}
        {settings.localMode === "ollama" && <label>Ollama URL<input value={settings.ollamaUrl} onChange={(e) => patch({ ollamaUrl: e.target.value })} /></label>}
        {settings.localMode === "lmstudio" && <label>LM Studio URL<input value={settings.lmstudioUrl} onChange={(e) => patch({ lmstudioUrl: e.target.value })} /></label>}
        {(settings.localMode === "ollama" || settings.localMode === "lmstudio") && (
          <>
            <label>Local model name<input value={settings.localEndpointModel} onChange={(e) => patch({ localEndpointModel: e.target.value })} /></label>
            <button onClick={() => void probeLocal()}>Test local server</button>
            <p className="hint">{status}</p>
          </>
        )}
      </section>

      <section className="card">
        <h2>Voice</h2>
        <label>Voice language<select value={settings.voiceLang} onChange={(e) => patch({ voiceLang: e.target.value as AppSettings["voiceLang"] })}><option value="en-IN">English (India)</option><option value="hi-IN">Hindi</option><option value="gu-IN">Gujarati</option></select></label>
        <label className="check"><input type="checkbox" checked={settings.autoSpeak} onChange={(e) => patch({ autoSpeak: e.target.checked })} /> Speak every reply aloud</label>
        <label>Voice<select value={settings.voiceName} onChange={(e) => patch({ voiceName: e.target.value })}><option value="">Browser default</option>{voices.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}</select></label>
        <label>Speed {settings.voiceRate.toFixed(1)}<input type="range" min="0.6" max="1.6" step="0.1" value={settings.voiceRate} onChange={(e) => patch({ voiceRate: Number(e.target.value) })} /></label>
        <label>Pitch {settings.voicePitch.toFixed(1)}<input type="range" min="0.6" max="1.6" step="0.1" value={settings.voicePitch} onChange={(e) => patch({ voicePitch: Number(e.target.value) })} /></label>
        <label>{t(settings.uiLang, "cloudTts")}<input type="password" value={settings.cloudTtsKey} onChange={(e) => patch({ cloudTtsKey: e.target.value })} /></label>
        <p className="hint">{t(settings.uiLang, "voiceHint")}</p>
      </section>

      <section className="card">
        <h2>Theme</h2>
        <label>Appearance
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
        <label>Accent colour<input type="color" value={settings.accent} onChange={(e) => patch({ accent: e.target.value })} /></label>
        <div className="swatches">
          {["#e8b86d", "#7eb6ff", "#7ddbb0", "#f0a0c0", "#c4a1ff", "#f0c14a"].map((color) => (
            <button key={color} style={{ background: color }} aria-label={color} onClick={() => patch({ accent: color })} />
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Language</h2>
        <label>App language
          <select value={settings.uiLang} onChange={(e) => patch({ uiLang: e.target.value as AppSettings["uiLang"] })}>
            <option value="auto">Auto</option>
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="gu">ગુજરાતી</option>
          </select>
        </label>
        <p className="hint">Chat replies follow the language of each message, including Hinglish and Gujlish. Qwen local models handle Hindi and Gujarati better than Llama or Phi.</p>
        <label>Answer style
          <select value={settings.answerStyle || "auto"} onChange={(e) => patch({ answerStyle: e.target.value as AppSettings["answerStyle"] })}>
            <option value="auto">Auto</option>
            <option value="step">Always step by step</option>
            <option value="normal">Normal</option>
          </select>
        </label>
      </section>

      <section className="card">
        <h2>Helpers</h2>
        <label className="check"><input type="checkbox" checked={settings.helpersEnabled} onChange={(e) => patch({ helpersEnabled: e.target.checked })} /> Show roaming helpers</label>
        <label>How many roam<input type="number" min={1} max={5} value={settings.helperCount} onChange={(e) => patch({ helperCount: Number(e.target.value) })} /></label>
        <label className="check"><input type="checkbox" checked={settings.overlayEnabled} onChange={(e) => patch({ overlayEnabled: e.target.checked })} /> {t(settings.uiLang, "overlayHelpers")}</label>
        <p className="hint">{t(settings.uiLang, "overlayHint")}</p>
        <a href="#/overlay-setup">{t(settings.uiLang, "overlaySetup")}</a>
      </section>

      <section className="card">
        <h2>GitHub</h2>
        <label>Username<input value={settings.githubOwner} onChange={(e) => patch({ githubOwner: e.target.value })} placeholder="KishanLila" /></label>
        <label>Repository<input value={settings.githubRepo} onChange={(e) => patch({ githubRepo: e.target.value })} placeholder="saathi-" /></label>
        <label>Branch<input value={settings.githubBranch} onChange={(e) => patch({ githubBranch: e.target.value })} /></label>
        <label>Fine-grained token<input type="password" value={settings.githubToken} onChange={(e) => patch({ githubToken: e.target.value })} /></label>
        <label>Results passphrase (optional)<input type="password" value={settings.resultsPassphrase} onChange={(e) => patch({ resultsPassphrase: e.target.value })} /></label>
        <button onClick={() => testGithub(settings).then(setStatus).catch((e) => setStatus(String(e.message || e)))}>Test GitHub</button>
        <p className="hint">{status}</p>
      </section>

      <section className="card">
        <h2>System prompt</h2>
        <textarea rows={5} value={settings.systemPrompt} onChange={(e) => patch({ systemPrompt: e.target.value })} />
      </section>
    </div>
  );
}
