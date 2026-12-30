import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const AGENT_TOOLS = [
  { name: "web_search", description: "Search the web", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
  { name: "web_fetch", description: "Fetch a web page as text", parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] } },
  { name: "weather_now", description: "Weather for a place", parameters: { type: "object", properties: { place: { type: "string" } } } },
  { name: "rss_headlines", description: "Read an RSS feed", parameters: { type: "object", properties: { feed: { type: "string" } } } },
  { name: "github_issues", description: "List GitHub issues", parameters: { type: "object", properties: { repo: { type: "string" } } } },
  { name: "gmail_search", description: "Search Gmail", parameters: { type: "object", properties: { query: { type: "string" } } } },
  { name: "gmail_draft", description: "Create a Gmail draft. Never send.", parameters: { type: "object", properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } }, required: ["to", "subject", "body"] } },
  { name: "calendar_list", description: "List calendar events", parameters: { type: "object", properties: {} } },
  { name: "calendar_create", description: "Create a calendar event", parameters: { type: "object", properties: { title: { type: "string" }, start: { type: "string" }, end: { type: "string" } }, required: ["title", "start"] } },
  { name: "drive_search", description: "Search Drive files", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
  { name: "notify_send", description: "Send ntfy or Telegram alert", parameters: { type: "object", properties: { title: { type: "string" }, body: { type: "string" } }, required: ["body"] } },
  { name: "run_shell", description: "Run a shell command in the job workspace", parameters: { type: "object", properties: { command: { type: "string" } }, required: ["command"] } },
  { name: "write_file", description: "Write a file in the job workspace", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] } },
  { name: "read_file", description: "Read a file in the job workspace", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
  { name: "browse_page", description: "Open a page in a headless browser and return text. If a CAPTCHA, login, OTP, or security question appears, stop and ask the user.", parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] } },
  { name: "parcel_track", description: "Track a parcel by tracking number. Never bypass a CAPTCHA.", parameters: { type: "object", properties: { trackingNumber: { type: "string" }, carrier: { type: "string" } }, required: ["trackingNumber"] } },
  { name: "load_skill", description: "Load full instructions for an enabled skill", parameters: { type: "object", properties: { skill: { type: "string" } }, required: ["skill"] } },
  { name: "propose_memory", description: "Propose a personal fact. Background jobs cannot save private memory into a public repo; tell the user to approve it in the app.", parameters: { type: "object", properties: { fact: { type: "string" } }, required: ["fact"] } },
];

export async function runConnector(name, args, ctx) {
  if (process.env.CONNECTOR_MOCK === "1") return mockConnector(name, args, ctx);
  try {
    if (name === "web_search") return await webSearch(args.query);
    if (name === "web_fetch") return await webFetch(args.url);
    if (name === "weather_now") return await weather(args.place || "Delhi");
    if (name === "rss_headlines") return await rss(args.feed);
    if (name === "github_issues") return await githubIssues(args.repo);
    if (name === "gmail_search") return await gmailSearch(args.query || "in:inbox");
    if (name === "gmail_draft") return await gmailDraft(args);
    if (name === "calendar_list") return await calendarList();
    if (name === "calendar_create") return await calendarCreate(args);
    if (name === "drive_search") return await driveSearch(args.query);
    if (name === "notify_send") return await notifySend(args);
    if (name === "run_shell") return await runShell(args.command, ctx.workspace);
    if (name === "write_file") return await writeWorkspace(ctx.workspace, args.path, args.content);
    if (name === "read_file") return await readWorkspace(ctx.workspace, args.path);
    if (name === "browse_page") return await browsePage(args.url, ctx);
    if (name === "parcel_track") return await parcelTrack(args);
    if (name === "load_skill") {
      const { loadSkillBody } = await import("./skills.mjs");
      return await loadSkillBody(args.skill);
    }
    if (name === "propose_memory") {
      return `Ask the user to approve this memory in the app About me screen: ${args.fact || ""}`;
    }
    return `Unknown tool ${name}`;
  } catch (err) {
    if (err?.name === "ChallengeError") throw err;
    return err instanceof Error ? err.message : String(err);
  }
}

async function mockConnector(name, args, ctx) {
  if (name === "write_file") return writeWorkspace(ctx.workspace, args.path, args.content);
  if (name === "read_file") return readWorkspace(ctx.workspace, args.path);
  if (name === "web_fetch") return `Mock page text for ${args.url}`;
  if (name === "run_shell") return `Mock shell: ${args.command}`;
  if (name === "gmail_draft") return `Draft created for ${args.to}. Not sent.`;
  if (name === "weather_now") return "Mock weather: Delhi 31°C";
  if (name === "parcel_track") return `Mock tracking for ${args.trackingNumber}: in transit`;
  if (name === "load_skill") return `Mock skill ${args.skill}`;
  if (name === "propose_memory") return `Mock memory proposal: ${args.fact}`;
  if (name === "browse_page" && /captcha|otp|login/i.test(args.url || "")) {
    const { ChallengeError } = await import("./challenge.mjs");
    throw new ChallengeError({ id: "ch_mock", kind: "captcha", url: args.url, prompt: "Type the CAPTCHA", status: "waiting" });
  }
  return `Mock ${name}: ${JSON.stringify(args)}`;
}

async function webSearch(query) {
  const headers = { "Content-Type": "application/json" };
  if (process.env.TAVILY_API_KEY) headers.Authorization = `Bearer ${process.env.TAVILY_API_KEY}`;
  else headers["X-Tavily-Access-Mode"] = "keyless";
  const res = await fetch("https://api.tavily.com/search", { method: "POST", headers, body: JSON.stringify({ query, max_results: 5 }) });
  if (!res.ok) {
    const ddg = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`);
    return (await ddg.text()).replace(/<[^>]+>/g, " ").slice(0, 4000);
  }
  const json = await res.json();
  return (json.results || []).map((r) => `${r.title}\n${r.url}\n${r.content}`).join("\n\n");
}

async function webFetch(url) {
  const res = await fetch(url, { headers: { "User-Agent": "SaathiBot/1.0" } });
  const text = await res.text();
  return text.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 8000);
}

async function weather(place) {
  const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1`);
  const g = await geo.json();
  const hit = g.results?.[0];
  if (hit) {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m&timezone=Asia%2FKolkata`);
    if (res.ok) {
      const data = await res.json();
      return `${hit.name}: ${data.current?.temperature_2m}°C`;
    }
  }
  const wttr = await fetch(`https://wttr.in/${encodeURIComponent(place)}?format=j1`);
  const data = await wttr.json();
  return `${place}: ${data.current_condition?.[0]?.temp_C}°C`;
}

async function rss(feed) {
  const url = feed || "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml";
  const xml = await (await fetch(url)).text();
  return [...xml.matchAll(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/gi)].slice(1, 9).map((m) => `• ${m[1].trim()}`).join("\n");
}

async function githubIssues(repo) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const target = repo || process.env.GITHUB_REPOSITORY;
  const res = await fetch(`https://api.github.com/repos/${target}/issues?per_page=8`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
  });
  const issues = await res.json();
  return (issues || []).map((i) => `#${i.number} ${i.title}`).join("\n");
}

async function googleToken() {
  if (!process.env.GOOGLE_REFRESH_TOKEN) throw new Error("GOOGLE_REFRESH_TOKEN is not set");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error(json.error || "Google token refresh failed");
  return json.access_token;
}

async function gmailSearch(query) {
  if (process.env.GOOGLE_REFRESH_TOKEN) {
    const token = await googleToken();
    const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8&q=${encodeURIComponent(query)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    return JSON.stringify(data.messages || []);
  }
  return imapSearch();
}

async function gmailDraft(args) {
  if (!process.env.GOOGLE_REFRESH_TOKEN) throw new Error("Gmail drafts in Actions need Google OAuth secrets. IMAP can read mail only.");
  const token = await googleToken();
  const raw = Buffer.from(`To: ${args.to}\r\nSubject: ${args.subject}\r\n\r\n${args.body}`).toString("base64url");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw } }),
  });
  if (!res.ok) throw new Error(`Draft failed ${res.status}`);
  return "Draft saved. Not sent.";
}

async function calendarList() {
  const token = await googleToken();
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=8&singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(new Date().toISOString())}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  return (data.items || []).map((e) => `${e.start?.dateTime || e.start?.date} ${e.summary}`).join("\n");
}

async function calendarCreate(args) {
  const token = await googleToken();
  const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: args.title,
      start: { dateTime: args.start, timeZone: "Asia/Kolkata" },
      end: { dateTime: args.end || args.start, timeZone: "Asia/Kolkata" },
    }),
  });
  if (!res.ok) throw new Error(`Calendar create failed ${res.status}`);
  return "Event created";
}

async function driveSearch(query) {
  const token = await googleToken();
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?pageSize=8&q=${encodeURIComponent(`name contains '${query}'`)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  return (data.files || []).map((f) => `${f.name} ${f.id}`).join("\n");
}

async function notifySend(args) {
  const { notify } = await import("./notify.mjs");
  return (await notify(args.title || "Saathi", args.body)).join(", ");
}

async function imapSearch() {
  const { fetchRecentMail } = await import("./mail.mjs");
  const mail = await fetchRecentMail(8, 0);
  return mail.messages.map((m) => `${m.from} | ${m.subject}\n${m.snippet}`).join("\n\n");
}

function safePath(workspace, rel) {
  const full = path.resolve(workspace, rel);
  if (!full.startsWith(path.resolve(workspace))) throw new Error("Path escapes workspace");
  return full;
}

async function writeWorkspace(workspace, rel, content) {
  const full = safePath(workspace, rel);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, content);
  return `Wrote ${rel}`;
}

async function readWorkspace(workspace, rel) {
  return readFile(safePath(workspace, rel), "utf8");
}

async function runShell(command, workspace) {
  if (/rm\s+-rf\s+\/|mkfs|shutdown|reboot|: \(\)/.test(command)) throw new Error("That command is blocked.");
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, cwd: workspace, timeout: 60000 });
    let out = "";
    child.stdout.on("data", (d) => {
      out += d.toString();
    });
    child.stderr.on("data", (d) => {
      out += d.toString();
    });
    child.on("close", (code) => resolve(`exit ${code}\n${out.slice(0, 6000)}`));
  });
}

async function browsePage(url, ctx = {}) {
  try {
    const { openCheckedPage } = await import("./challenge.mjs");
    const page = await openCheckedPage(url, { jobId: ctx.jobId, reply: ctx.challengeReply });
    const text = await page.innerText("body");
    await page.context().browser()?.close();
    return text.slice(0, 8000);
  } catch (err) {
    if (err?.name === "ChallengeError") throw err;
    return `Headless browser unavailable: ${err instanceof Error ? err.message : err}`;
  }
}

async function parcelTrack(args) {
  const { trackParcel } = await import("./parcels.mjs");
  const result = await trackParcel(args.trackingNumber, args.carrier || "");
  const lines = (result.timeline || []).map((e) => `${e.at} ${e.status} ${e.detail}`).join("\n");
  return `${result.carrierLabel} ${result.trackingNumber}: ${result.statusText}\n${lines}`;
}

export async function listWorkspace(workspace) {
  try {
    return await readdir(workspace);
  } catch {
    return [];
  }
}
