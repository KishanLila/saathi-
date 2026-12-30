import { useState } from "react";
import { CONNECTOR_CARDS, runTool } from "../connectors/registry";
import { connectGoogle, getGoogleToken } from "../connectors/google";
import type { AppSettings } from "../types";

export function ConnectorsView({ settings, onChange }: { settings: AppSettings; onChange: (next: AppSettings) => void }) {
  const [status, setStatus] = useState(getGoogleToken() ? "Google is connected for this browser tab." : "Google is not connected yet.");

  function patch(partial: Partial<AppSettings["connectors"]>) {
    onChange({ ...settings, connectors: { ...settings.connectors, ...partial } });
  }

  return (
    <div className="page">
      <h1>Connectors</h1>
      <p className="muted">Turn a connector on to let every helper use it in chat. Secret-heavy work also runs in GitHub Actions.</p>
      {CONNECTOR_CARDS.map((card) => (
        <section key={card.id} className="card">
          <label className="check">
            <input
              type="checkbox"
              checked={Boolean(settings.connectors[card.id as keyof AppSettings["connectors"]])}
              onChange={(e) => patch({ [card.id]: e.target.checked } as Partial<AppSettings["connectors"]>)}
            />
            <strong>{card.name}</strong>
          </label>
          <p className="muted">{card.where} · {card.note}</p>
        </section>
      ))}
      <section className="card">
        <h2>Keys and places</h2>
        <label>Default weather place<input value={settings.connectors.weatherPlace} onChange={(e) => patch({ weatherPlace: e.target.value })} /></label>
        <label>RSS feeds (one per line)<textarea rows={3} value={settings.connectors.rssFeeds} onChange={(e) => patch({ rssFeeds: e.target.value })} /></label>
        <label>Tavily key (optional)<input type="password" value={settings.connectors.tavilyKey} onChange={(e) => patch({ tavilyKey: e.target.value })} /></label>
        <label>Jina key (optional)<input type="password" value={settings.connectors.jinaKey} onChange={(e) => patch({ jinaKey: e.target.value })} /></label>
        <label>AfterShip key (optional)<input type="password" value={settings.connectors.aftershipKey} onChange={(e) => patch({ aftershipKey: e.target.value })} /></label>
        <label>17TRACK key (optional)<input type="password" value={settings.connectors.seventeenTrackKey} onChange={(e) => patch({ seventeenTrackKey: e.target.value })} /></label>
        <label>Google OAuth client ID<input value={settings.connectors.googleClientId} onChange={(e) => patch({ googleClientId: e.target.value })} /></label>
        <button className="primary" onClick={() => connectGoogle(settings.connectors.googleClientId).then(() => setStatus("Google connected.")).catch((e) => setStatus(String(e.message || e)))}>Connect Google</button>
        <label>ntfy topic<input value={settings.connectors.ntfyTopic} onChange={(e) => patch({ ntfyTopic: e.target.value })} /></label>
        <label>Telegram bot token<input type="password" value={settings.connectors.telegramBotToken} onChange={(e) => patch({ telegramBotToken: e.target.value })} /></label>
        <label>Telegram chat id<input value={settings.connectors.telegramChatId} onChange={(e) => patch({ telegramChatId: e.target.value })} /></label>
        <label>Deriv app id<input value={settings.connectors.derivAppId} onChange={(e) => patch({ derivAppId: e.target.value })} placeholder="Your own Deriv app id" /></label>
        <label>Deriv API token<input type="password" value={settings.connectors.derivToken} onChange={(e) => patch({ derivToken: e.target.value })} placeholder="Read-only token recommended" /></label>
        <p className="hint">The Deriv token stays in this browser. It is sent only to ws.derivws.com. Saathi never places a trade. For background close alerts, also add DERIV_API_TOKEN and DERIV_APP_ID as GitHub Actions secrets.</p>
        <button onClick={() => runTool("weather_now", { place: settings.connectors.weatherPlace }, settings).then((r) => setStatus(r.text))}>Test weather</button>
        <button onClick={() => runTool("notify_send", { title: settings.botName || "Saathi", body: "Test notification from Saathi" }, settings).then((r) => setStatus(r.text))}>Test phone alert</button>
        <p className="hint">{status}</p>
      </section>
    </div>
  );
}
