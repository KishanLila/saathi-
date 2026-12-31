import type { AppSettings, GmailDraft, ToolSpec } from "../types";
import { googleFetch } from "./google";
import { detectCarrier, trackFromBrowser } from "../lib/parcels";
import { findSkill, loadSkillCache } from "../lib/skills";
import { proposeMemory } from "../lib/profile";
import { derivSnapshot } from "../lib/deriv";
import { fetchCrypto, fetchForex, fetchStockFromBrowser, yahooSymbol } from "../lib/markets";
import { saveHtmlPage } from "../lib/pages";
import { searchPastChats } from "../lib/memory";
import { collectDiagnostics, diagnosticsPrompt } from "../lib/diagnostics";

export interface ConnectorResult {
  text: string;
  draft?: GmailDraft;
}

type ToolFn = (args: Record<string, unknown>, settings: AppSettings) => Promise<ConnectorResult>;

function str(args: Record<string, unknown>, key: string, fallback = ""): string {
  const value = args[key];
  return typeof value === "string" ? value : fallback;
}

async function weatherNow(args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  const place = str(args, "place", settings.connectors.weatherPlace || "Delhi");
  try {
    const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1`);
    const geoJson = (await geo.json()) as { results?: { latitude: number; longitude: number; name: string; country?: string }[] };
    const hit = geoJson.results?.[0];
    if (hit) {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia%2FKolkata&forecast_days=3`;
      const res = await fetch(url);
      if (res.ok) {
        const data = (await res.json()) as {
          current?: { temperature_2m: number; wind_speed_10m: number; weather_code: number };
          daily?: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[] };
        };
        const days = (data.daily?.time || [])
          .map((day, i) => `${day}: ${data.daily!.temperature_2m_min[i]}–${data.daily!.temperature_2m_max[i]}°C, rain ${data.daily!.precipitation_sum[i]} mm`)
          .join("\n");
        return {
          text: `Weather for ${hit.name}${hit.country ? ", " + hit.country : ""} (Open-Meteo):\nNow ${data.current?.temperature_2m}°C, wind ${data.current?.wind_speed_10m} km/h.\n${days}`,
        };
      }
    }
  } catch {
    /* fallback below */
  }
  const wttr = await fetch(`https://wttr.in/${encodeURIComponent(place)}?format=j1`);
  if (!wttr.ok) throw new Error("Weather lookup failed.");
  const data = (await wttr.json()) as { current_condition?: { temp_C: string; weatherDesc?: { value: string }[]; humidity: string }[]; nearest_area?: { areaName?: { value: string }[] }[] };
  const cur = data.current_condition?.[0];
  return { text: `Weather for ${place} (wttr.in): ${cur?.temp_C}°C, ${cur?.weatherDesc?.[0]?.value || ""}, humidity ${cur?.humidity}%.` };
}

async function tavilySearch(query: string, settings: AppSettings, max = 5): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (settings.connectors.tavilyKey) headers.Authorization = `Bearer ${settings.connectors.tavilyKey}`;
  else headers["X-Tavily-Access-Mode"] = "keyless";
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers,
    body: JSON.stringify({ query, max_results: max }),
  });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = (await res.json()) as { results?: { title: string; url: string; content: string }[] };
  return (data.results || []).map((r, i) => `${i + 1}. ${r.title}\n${r.url}\n${r.content}`).join("\n\n") || "No results.";
}

async function webSearch(args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  const query = str(args, "query");
  if (!query) throw new Error("query is required");
  return { text: await tavilySearch(query, settings, Number(args.max_results) || 5) };
}

async function webFetch(args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  const url = str(args, "url");
  if (!/^https?:\/\//i.test(url)) throw new Error("url must start with http");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (settings.connectors.tavilyKey) headers.Authorization = `Bearer ${settings.connectors.tavilyKey}`;
  else headers["X-Tavily-Access-Mode"] = "keyless";
  const extract = await fetch("https://api.tavily.com/extract", {
    method: "POST",
    headers,
    body: JSON.stringify({ urls: [url] }),
  });
  if (extract.ok) {
    const data = (await extract.json()) as { results?: { raw_content?: string; url: string }[] };
    const text = data.results?.[0]?.raw_content;
    if (text) return { text: text.slice(0, 8000) };
  }
  if (settings.connectors.jinaKey) {
    const jina = await fetch(`https://r.jina.ai/${url}`, { headers: { Authorization: `Bearer ${settings.connectors.jinaKey}` } });
    if (jina.ok) return { text: (await jina.text()).slice(0, 8000) };
  }
  throw new Error("Could not read that page. Try a Tavily or Jina key in Connectors.");
}

async function rssHeadlines(args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  const feeds = (str(args, "feed") || settings.connectors.rssFeeds)
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  for (const feed of feeds.slice(0, 3)) {
    try {
      const res = await fetch(feed);
      if (!res.ok) throw new Error("direct fetch failed");
      const xml = await res.text();
      chunks.push(parseRss(xml, feed));
    } catch {
      const page = await webFetch({ url: feed }, settings);
      chunks.push(page.text.slice(0, 2500));
    }
  }
  return { text: chunks.join("\n\n") || "No headlines." };
}

export function parseRss(xml: string, feed: string): string {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 8);
  if (!items.length) return `${feed}: no items found.`;
  return items
    .map((item) => {
      const title = item[1].match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1]?.trim() || "Untitled";
      const link = item[1].match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i)?.[1]?.trim() || "";
      return `• ${title}${link ? "\n  " + link : ""}`;
    })
    .join("\n");
}

async function githubIssues(args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  if (!settings.githubToken) throw new Error("Add a GitHub token in Settings.");
  const repo = str(args, "repo", `${settings.githubOwner}/${settings.githubRepo}`);
  const res = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=10`, {
    headers: { Authorization: `Bearer ${settings.githubToken}`, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error(`GitHub issues failed (${res.status})`);
  const issues = (await res.json()) as { number: number; title: string; html_url: string }[];
  return { text: issues.map((i) => `#${i.number} ${i.title}\n${i.html_url}`).join("\n\n") || "No open issues." };
}

async function gmailSearch(args: Record<string, unknown>): Promise<ConnectorResult> {
  const q = str(args, "query", "in:inbox");
  const res = await googleFetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8&q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error(`Gmail search failed (${res.status})`);
  const data = (await res.json()) as { messages?: { id: string }[] };
  const lines: string[] = [];
  for (const msg of data.messages || []) {
    const one = await googleFetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
    const json = (await one.json()) as { snippet?: string; payload?: { headers?: { name: string; value: string }[] } };
    const headers = Object.fromEntries((json.payload?.headers || []).map((h) => [h.name, h.value]));
    lines.push(`${headers.Date || ""} | ${headers.From || ""}\n${headers.Subject || "(no subject)"}\n${json.snippet || ""}\nid:${msg.id}`);
  }
  return { text: lines.join("\n\n") || "No messages." };
}

async function gmailRead(args: Record<string, unknown>): Promise<ConnectorResult> {
  const id = str(args, "id");
  const res = await googleFetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`);
  if (!res.ok) throw new Error(`Gmail read failed (${res.status})`);
  const json = (await res.json()) as { snippet?: string; payload?: { headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: { mimeType: string; body?: { data?: string } }[] } };
  const headers = Object.fromEntries((json.payload?.headers || []).map((h) => [h.name, h.value]));
  const part = json.payload?.parts?.find((p) => p.mimeType === "text/plain") || json.payload;
  const raw = part?.body?.data ? decodeB64Url(part.body.data) : json.snippet || "";
  return { text: `From: ${headers.From}\nSubject: ${headers.Subject}\n\n${raw.slice(0, 6000)}` };
}

function decodeB64Url(data: string): string {
  const pad = data.replace(/-/g, "+").replace(/_/g, "/");
  return decodeURIComponent(escape(atob(pad)));
}

async function gmailDraft(args: Record<string, unknown>): Promise<ConnectorResult> {
  const to = str(args, "to");
  const subject = str(args, "subject");
  const body = str(args, "body");
  const raw = btoa(unescape(encodeURIComponent(`To: ${to}\r\nSubject: ${subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}`)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  const res = await googleFetch("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw } }),
  });
  if (!res.ok) throw new Error(`Could not create draft (${res.status})`);
  const json = (await res.json()) as { id: string };
  return {
    text: `Draft saved. It will not be sent until you tap Send in the app.\nTo: ${to}\nSubject: ${subject}`,
    draft: { draftId: json.id, to, subject, body },
  };
}

export async function sendGmailDraft(draftId: string): Promise<void> {
  const res = await googleFetch(`https://gmail.googleapis.com/gmail/v1/users/me/drafts/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: draftId }),
  });
  if (!res.ok) throw new Error(`Send failed (${res.status})`);
}

async function calendarList(): Promise<ConnectorResult> {
  const now = new Date().toISOString();
  const res = await googleFetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=10&singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(now)}`);
  if (!res.ok) throw new Error(`Calendar list failed (${res.status})`);
  const data = (await res.json()) as { items?: { summary?: string; start?: { dateTime?: string; date?: string }; htmlLink?: string }[] };
  return {
    text:
      (data.items || [])
        .map((e) => `${e.start?.dateTime || e.start?.date || ""} — ${e.summary || "(no title)"}`)
        .join("\n") || "No upcoming events.",
  };
}

async function calendarCreate(args: Record<string, unknown>): Promise<ConnectorResult> {
  const summary = str(args, "title");
  const start = str(args, "start");
  const end = str(args, "end", start);
  const res = await googleFetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      summary,
      start: { dateTime: start, timeZone: "Asia/Kolkata" },
      end: { dateTime: end, timeZone: "Asia/Kolkata" },
    }),
  });
  if (!res.ok) throw new Error(`Calendar create failed (${res.status})`);
  const json = (await res.json()) as { htmlLink?: string };
  return { text: `Event created: ${summary}\n${json.htmlLink || ""}` };
}

async function driveSearch(args: Record<string, unknown>): Promise<ConnectorResult> {
  const q = str(args, "query");
  const res = await googleFetch(`https://www.googleapis.com/drive/v3/files?pageSize=8&fields=files(id,name,mimeType,modifiedTime)&q=${encodeURIComponent(`name contains '${q.replace(/'/g, "\\'")}'`)}`);
  if (!res.ok) throw new Error(`Drive search failed (${res.status})`);
  const data = (await res.json()) as { files?: { id: string; name: string; mimeType: string }[] };
  return { text: (data.files || []).map((f) => `${f.name} (${f.mimeType})\nid:${f.id}`).join("\n\n") || "No files." };
}

async function driveRead(args: Record<string, unknown>): Promise<ConnectorResult> {
  const id = str(args, "id");
  const meta = await googleFetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=name,mimeType`);
  const info = (await meta.json()) as { name: string; mimeType: string };
  const exportMime = info.mimeType.includes("document") ? "text/plain" : "";
  const url = exportMime
    ? `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(exportMime)}`
    : `https://www.googleapis.com/drive/v3/files/${id}?alt=media`;
  const res = await googleFetch(url);
  if (!res.ok) throw new Error(`Drive read failed (${res.status})`);
  return { text: `${info.name}\n\n${(await res.text()).slice(0, 8000)}` };
}

async function notifySend(args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  const title = str(args, "title", "Saathi");
  const body = str(args, "body");
  const notes: string[] = [];
  if (settings.connectors.ntfyTopic) {
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(settings.connectors.ntfyTopic)}`, {
      method: "POST",
      headers: { Title: title },
      body,
    });
    notes.push(res.ok ? "ntfy sent" : `ntfy failed (${res.status})`);
  }
  if (settings.connectors.telegramBotToken && settings.connectors.telegramChatId) {
    const res = await fetch(`https://api.telegram.org/bot${settings.connectors.telegramBotToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: settings.connectors.telegramChatId, text: `${title}\n${body}` }),
    });
    notes.push(res.ok ? "Telegram sent" : `Telegram failed (${res.status})`);
  }
  if (!notes.length) throw new Error("Add an ntfy topic or Telegram bot in Connectors.");
  return { text: notes.join(", ") };
}

const TOOLS: Record<string, { spec: ToolSpec; enabled: (s: AppSettings) => boolean; run: ToolFn }> = {
  weather_now: {
    spec: { name: "weather_now", description: "Current weather and 3-day forecast for a place.", parameters: { type: "object", properties: { place: { type: "string" } } } },
    enabled: (s) => s.connectors.weather,
    run: weatherNow,
  },
  web_search: {
    spec: { name: "web_search", description: "Search the web and return titles, links, and snippets.", parameters: { type: "object", properties: { query: { type: "string" }, max_results: { type: "number" } }, required: ["query"] } },
    enabled: (s) => s.connectors.web,
    run: webSearch,
  },
  web_fetch: {
    spec: { name: "web_fetch", description: "Read a web page as text.", parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] } },
    enabled: (s) => s.connectors.web,
    run: webFetch,
  },
  rss_headlines: {
    spec: { name: "rss_headlines", description: "Read RSS or news headlines.", parameters: { type: "object", properties: { feed: { type: "string" } } } },
    enabled: (s) => s.connectors.rss,
    run: rssHeadlines,
  },
  github_issues: {
    spec: { name: "github_issues", description: "List open GitHub issues for a repo.", parameters: { type: "object", properties: { repo: { type: "string" } } } },
    enabled: (s) => s.connectors.github,
    run: githubIssues,
  },
  gmail_search: {
    spec: { name: "gmail_search", description: "Search Gmail. Read only.", parameters: { type: "object", properties: { query: { type: "string" } } } },
    enabled: (s) => s.connectors.gmail,
    run: (args) => gmailSearch(args),
  },
  gmail_read: {
    spec: { name: "gmail_read", description: "Read one Gmail message by id.", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
    enabled: (s) => s.connectors.gmail,
    run: (args) => gmailRead(args),
  },
  gmail_draft: {
    spec: { name: "gmail_draft", description: "Create a Gmail draft. Never send.", parameters: { type: "object", properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } }, required: ["to", "subject", "body"] } },
    enabled: (s) => s.connectors.gmail,
    run: (args) => gmailDraft(args),
  },
  calendar_list: {
    spec: { name: "calendar_list", description: "List upcoming Google Calendar events.", parameters: { type: "object", properties: {} } },
    enabled: (s) => s.connectors.calendar,
    run: () => calendarList(),
  },
  calendar_create: {
    spec: { name: "calendar_create", description: "Create a Google Calendar event. Times are Asia/Kolkata ISO strings.", parameters: { type: "object", properties: { title: { type: "string" }, start: { type: "string" }, end: { type: "string" } }, required: ["title", "start"] } },
    enabled: (s) => s.connectors.calendar,
    run: (args) => calendarCreate(args),
  },
  drive_search: {
    spec: { name: "drive_search", description: "Search Google Drive files by name.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
    enabled: (s) => s.connectors.drive,
    run: (args) => driveSearch(args),
  },
  drive_read: {
    spec: { name: "drive_read", description: "Read a Google Drive file by id.", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
    enabled: (s) => s.connectors.drive,
    run: (args) => driveRead(args),
  },
  notify_send: {
    spec: { name: "notify_send", description: "Send a phone notification through ntfy or Telegram.", parameters: { type: "object", properties: { title: { type: "string" }, body: { type: "string" } }, required: ["body"] } },
    enabled: (s) => s.connectors.notify,
    run: notifySend,
  },
  parcel_track: {
    spec: {
      name: "parcel_track",
      description: "Track a parcel. Auto-detects India Post, Delhivery, Blue Dart, DTDC, Ekart, Xpressbees, Shadowfax, Ecom Express, FedEx, UPS, and DHL. Never bypass a CAPTCHA.",
      parameters: { type: "object", properties: { trackingNumber: { type: "string" }, carrier: { type: "string" } }, required: ["trackingNumber"] },
    },
    enabled: (s) => s.connectors.parcels,
    run: parcelTrack,
  },
  propose_memory: {
    spec: {
      name: "propose_memory",
      description: "Propose a lasting personal fact for the user to approve. Do not treat it as saved until they approve it on About me.",
      parameters: { type: "object", properties: { fact: { type: "string" } }, required: ["fact"] },
    },
    enabled: () => true,
    run: async (args) => {
      const fact = str(args, "fact").trim();
      if (!fact) return { text: "No fact to remember." };
      const proposal = proposeMemory(fact);
      return { text: `Asked the user to approve this memory: ${proposal.text}` };
    },
  },
  market_quote: {
    spec: {
      name: "market_quote",
      description: "Get a stock, crypto, or forex quote. Stocks use NSE/BSE symbols. Not investment advice.",
      parameters: { type: "object", properties: { kind: { type: "string" }, symbol: { type: "string" }, exchange: { type: "string" } }, required: ["kind", "symbol"] },
    },
    enabled: (s) => s.connectors.markets,
    run: async (args) => {
      const kind = str(args, "kind", "stock");
      const symbol = str(args, "symbol");
      const quote =
        kind === "crypto" ? await fetchCrypto(symbol) : kind === "forex" ? await fetchForex(symbol) : await fetchStockFromBrowser(yahooSymbol(symbol, str(args, "exchange") === "BSE" ? "BSE" : "NSE"));
      return { text: `${quote.symbol}: ${quote.price} ${quote.currency} (${quote.source}). This is not investment advice.` };
    },
  },
  deriv_snapshot: {
    spec: {
      name: "deriv_snapshot",
      description: "Read Deriv balance, open contracts, and profit table. Never places a trade.",
      parameters: { type: "object", properties: {} },
    },
    enabled: (s) => s.connectors.deriv,
    run: async (_args, settings) => {
      const snap = await derivSnapshot(settings);
      const open = snap.contracts.map((c) => `${c.contract_id} ${c.contract_type || ""} ${c.underlying_symbol || ""}`).join("\n") || "No open contracts.";
      return { text: `Deriv ${snap.loginid}: ${snap.balance} ${snap.currency}\n${open}\nRead-only. No trade was placed.` };
    },
  },
  save_page: {
    spec: {
      name: "save_page",
      description: "Save a simple HTML report page into the Library Pages folder.",
      parameters: { type: "object", properties: { title: { type: "string" }, html: { type: "string" } }, required: ["title", "html"] },
    },
    enabled: () => true,
    run: async (args) => {
      const file = await saveHtmlPage(str(args, "title", "Report"), str(args, "html"));
      return { text: `Saved page ${file.name} in Library / Pages.` };
    },
  },
  search_past_chats: {
    spec: {
      name: "search_past_chats",
      description: "Search past chats and stored chat summaries. Use this to recall what was discussed before.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    },
    enabled: (s) => s.chatHistoryRecall !== false,
    run: async (args, settings) => ({ text: await searchPastChats(str(args, "query"), settings) }),
  },
  make_guide: {
    spec: {
      name: "make_guide",
      description: "Return a step-by-step guide for a how-to, fix, setup, or process question. Include title and steps with instruction, and optional tip, warning, link, and check.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          steps: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                instruction: { type: "string" },
                tip: { type: "string" },
                warning: { type: "string" },
                check: { type: "string" },
                link: { type: "object", properties: { label: { type: "string" }, url: { type: "string" } } },
              },
              required: ["title", "instruction"],
            },
          },
        },
        required: ["title", "steps"],
      },
    },
    enabled: () => true,
    run: async (args) => ({ text: JSON.stringify({ guide: { title: args.title, steps: args.steps } }) }),
  },
  system_diagnostics: {
    spec: {
      name: "system_diagnostics",
      description: "Check Saathi phone permissions, overlay status, battery exemption, and the local crash log. Use this before troubleshooting Saathi or the phone.",
      parameters: { type: "object", properties: {} },
    },
    enabled: () => true,
    run: async () => {
      const report = await collectDiagnostics();
      return { text: `${diagnosticsPrompt(report)}\n${JSON.stringify({ guide: { title: "Fix Saathi on this phone", steps: report.steps } })}` };
    },
  },
  load_skill: {
    spec: {
      name: "load_skill",
      description: "Load the full instructions for an enabled skill by slug or name.",
      parameters: { type: "object", properties: { skill: { type: "string" } }, required: ["skill"] },
    },
    enabled: () => true,
    run: async (args) => {
      const skill = findSkill(loadSkillCache(), str(args, "skill"));
      if (!skill) return { text: "No skill with that name." };
      if (!skill.enabled) return { text: `${skill.name} is disabled.` };
      const files = skill.files.map((f) => f.path).join(", ");
      return { text: `# ${skill.name}\n\n${skill.body}${files ? `\n\nAttached files: ${files}` : ""}` };
    },
  },
};

async function parcelTrack(args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  const trackingNumber = str(args, "trackingNumber");
  const carrier = detectCarrier(trackingNumber, str(args, "carrier"));
  try {
    const tracked = await trackFromBrowser(trackingNumber, settings.connectors, carrier.id);
    const lines = tracked.timeline.map((e) => `${e.at} ${e.status} ${e.detail}`).join("\n");
    return { text: `${tracked.carrierLabel} ${carrier.trackingNumber}: ${tracked.statusText}\n${lines}` };
  } catch (err) {
    return {
      text: `${carrier.label} ${carrier.trackingNumber}: ${err instanceof Error ? err.message : String(err)} Add it on the Parcels screen so the GitHub Actions checker can follow it.`,
    };
  }
}

export function listTools(settings: AppSettings, allow?: string[]): ToolSpec[] {
  return Object.values(TOOLS)
    .filter((tool) => tool.enabled(settings) && (!allow || allow.length === 0 || allow.includes(tool.spec.name)))
    .map((tool) => tool.spec);
}

export async function runTool(name: string, args: Record<string, unknown>, settings: AppSettings): Promise<ConnectorResult> {
  const tool = TOOLS[name];
  if (!tool) return { text: `Unknown tool: ${name}` };
  if (!tool.enabled(settings)) return { text: `${name} is turned off in Connectors.` };
  try {
    return await tool.run(args, settings);
  } catch (err) {
    return { text: err instanceof Error ? err.message : String(err) };
  }
}

export const CONNECTOR_CARDS = [
  { id: "weather", name: "Weather", where: "Browser", note: "Open-Meteo, with wttr.in fallback. No key." },
  { id: "web", name: "Web search and pages", where: "Browser", note: "Tavily keyless or your free Tavily key. Optional Jina key." },
  { id: "rss", name: "RSS / news", where: "Browser", note: "Reads your feed list. Falls back to page extract if the feed blocks the browser." },
  { id: "github", name: "GitHub", where: "Browser", note: "Uses the GitHub token from Settings." },
  { id: "gmail", name: "Gmail", where: "Browser + Actions", note: "Read, search, summarise, draft. Send only after you confirm." },
  { id: "calendar", name: "Google Calendar", where: "Browser + Actions", note: "List and create events." },
  { id: "drive", name: "Google Drive", where: "Browser + Actions", note: "Search and read files." },
  { id: "notify", name: "Phone alerts", where: "Browser + Actions", note: "ntfy.sh topic and/or Telegram bot." },
  { id: "parcels", name: "Parcel tracking", where: "Browser + Actions", note: "Tracks Indian and international couriers. Free checks run on GitHub Actions. Optional AfterShip or 17TRACK key for instant browser lookups." },
  { id: "markets", name: "Market watcher", where: "Browser + Actions", note: "Crypto from CoinGecko, forex from Frankfurter, NSE/BSE stocks from Yahoo on GitHub Actions. Alerts on a price cross or X% move." },
  { id: "deriv", name: "Deriv (read-only)", where: "Browser + Actions", note: "Uses your own app id and API token. Reads balance, open contracts, and profit table. Never places a trade." },
  { id: "trains", name: "Train and PNR", where: "Actions browser", note: "Checks official Indian Railways pages. CAPTCHA stays with you." },
  { id: "notes", name: "Notes, to-do, health", where: "This device", note: "Local notes, reminders, and health nudges." },
  { id: "study", name: "Study coach", where: "This device", note: "Topics, daily quiz, spaced repetition, and streaks." },
  { id: "govt", name: "Government services", where: "Browser + Actions", note: "Official .gov.in guidance and application tracking. CAPTCHA and OTP stay with you." },
  { id: "bills", name: "Bills and recharge", where: "Browser + Actions", note: "Finds bill mail and reminds 3 days and 1 day before due." },
  { id: "prices", name: "Price drop watcher", where: "Actions browser", note: "Watches Amazon, Flipkart, and other product links. CAPTCHA stays with you." },
  { id: "whatsapp", name: "WhatsApp reply helper", where: "This device", note: "Drafts 2 or 3 replies. Never sends." },
  { id: "scanner", name: "Document scanner", where: "This device", note: "Camera or upload, OCR in English, Hindi, and Gujarati." },
  { id: "festivals", name: "Birthdays and festivals", where: "Browser + Actions", note: "Day-before reminders and greeting drafts." },
  { id: "screen", name: "Screen helper", where: "Android APK", note: "Reads the current screen only after you grant capture for that session." },
] as const;
