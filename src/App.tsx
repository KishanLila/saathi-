import { useEffect, useMemo, useState } from "react";
import { AboutMeView } from "./components/AboutMeView";
import { ActivityView } from "./components/ActivityView";
import { BillsView } from "./components/BillsView";
import { ChatView } from "./components/ChatView";
import { ConnectorsView } from "./components/ConnectorsView";
import { GovtView } from "./components/GovtView";
import { LibraryView } from "./components/LibraryView";
import { MarketsView } from "./components/MarketsView";
import { MoreView } from "./components/MoreView";
import { NotesView } from "./components/NotesView";
import { OccasionsView } from "./components/OccasionsView";
import { OverlayChat } from "./components/OverlayChat";
import { OverlaySetup } from "./components/OverlaySetup";
import { ParcelsView } from "./components/ParcelsView";
import { PricesView } from "./components/PricesView";
import { RoutinesView } from "./components/RoutinesView";
import { ScannerView } from "./components/ScannerView";
import { ScreenView } from "./components/ScreenView";
import { SettingsView } from "./components/SettingsView";
import { SkillsView } from "./components/SkillsView";
import { StudyView } from "./components/StudyView";
import { TrainsView } from "./components/TrainsView";
import { WhatsAppView } from "./components/WhatsAppView";
import { emitHelperEvent } from "./lib/events";
import { loadChallenges, loadParcels, loadResults } from "./lib/github";
import { t } from "./lib/i18n";
import type { LibraryFile } from "./lib/library";
import { isNativeApp, startOverlay, stopOverlay, syncOverlay } from "./lib/native";
import { loadSettings, saveSettings } from "./lib/settings";
import { applyTheme } from "./lib/theme";
import { Logo } from "./components/Logo";
import { MascotLayer } from "./mascots/MascotLayer";
import type { Helper, HelperAction } from "./mascots/cast";
import type { AppSettings } from "./types";

const TABS = [
  { id: "chat", hash: "#/chat" },
  { id: "routines", hash: "#/routines" },
  { id: "skills", hash: "#/skills" },
  { id: "library", hash: "#/library" },
  { id: "connectors", hash: "#/connectors" },
  { id: "parcels", hash: "#/parcels" },
  { id: "more", hash: "#/more" },
  { id: "about", hash: "#/about" },
  { id: "settings", hash: "#/settings" },
] as const;

const MORE = ["markets", "trains", "notes", "study", "govt", "bills", "prices", "scan", "whatsapp", "occasions", "screen"];

function currentTab(): string {
  const hash = location.hash.replace("#/", "") || "chat";
  if (hash.startsWith("overlay") || hash === "activity" || MORE.includes(hash)) return hash;
  return TABS.some((item) => item.id === hash) ? hash : "chat";
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [tab, setTab] = useState(currentTab);
  const [draft, setDraft] = useState("");
  const [attach, setAttach] = useState<LibraryFile | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [, setLangTick] = useState(0);

  useEffect(() => {
    saveSettings(settings);
    applyTheme(settings);
    void syncOverlay(settings);
    if (isNativeApp()) {
      if (settings.overlayEnabled) void startOverlay(settings).catch(() => {});
      else void stopOverlay().catch(() => {});
    }
  }, [settings]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onScheme = () => applyTheme(settings);
    mq.addEventListener("change", onScheme);
    return () => mq.removeEventListener("change", onScheme);
  }, [settings]);

  useEffect(() => {
    const onHash = () => setTab(currentTab());
    const onLang = () => setLangTick((n) => n + 1);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("lumen-lang", onLang);
    if (!location.hash) location.hash = "#/chat";
    document.documentElement.lang = settings.uiLang === "auto" ? "en" : settings.uiLang;
    document.title = settings.botName || "Saathi";
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("lumen-lang", onLang);
    };
  }, [settings.uiLang, settings.botName]);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo) return;
    let lastResult = "";
    let lastParcel = "";
    let lastChallenge = "";
    const poll = async () => {
      try {
        const results = await loadResults(settings);
        const top = results.items?.[0];
        if (top && top.id !== lastResult) {
          if (lastResult) emitHelperEvent({ kind: top.kind, title: top.title, ok: top.status === "ok" });
          lastResult = top.id;
        }
        const parcels = await loadParcels(settings);
        const stamp = parcels.parcels.map((p) => `${p.id}:${p.statusText}`).join("|");
        if (lastParcel && stamp !== lastParcel) emitHelperEvent({ kind: "parcel", title: parcels.parcels[0]?.statusText || "Parcel update" });
        lastParcel = stamp;
        const challenges = await loadChallenges(settings);
        const waiting = (challenges.challenges || []).find((c) => c.status === "waiting");
        if (waiting && waiting.id !== lastChallenge) {
          emitHelperEvent({ kind: "challenge", title: waiting.prompt });
          lastChallenge = waiting.id;
        }
      } catch {
        /* repo may be private or unset */
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 30000);
    return () => window.clearInterval(timer);
  }, [settings]);

  const overlay = tab.startsWith("overlay");
  const page = useMemo(() => {
    if (tab.startsWith("overlay-setup")) return <OverlaySetup settings={settings} onChange={setSettings} />;
    if (tab.startsWith("overlay")) return <OverlayChat settings={settings} />;
    if (tab === "parcels") return <ParcelsView settings={settings} />;
    if (tab === "more") return <MoreView settings={settings} />;
    if (tab === "markets") return <MarketsView settings={settings} />;
    if (tab === "trains") return <TrainsView settings={settings} />;
    if (tab === "notes") return <NotesView settings={settings} />;
    if (tab === "study") return <StudyView settings={settings} />;
    if (tab === "govt") return <GovtView settings={settings} />;
    if (tab === "bills") return <BillsView settings={settings} />;
    if (tab === "prices") return <PricesView settings={settings} />;
    if (tab === "scan") return <ScannerView settings={settings} />;
    if (tab === "whatsapp") return <WhatsAppView settings={settings} />;
    if (tab === "occasions") return <OccasionsView settings={settings} />;
    if (tab === "screen") return <ScreenView settings={settings} />;
    if (tab === "routines") return <RoutinesView settings={settings} />;
    if (tab === "skills") return <SkillsView settings={settings} />;
    if (tab === "library") {
      return (
        <LibraryView
          settings={settings}
          onAttach={(file) => {
            setAttach(file);
            location.hash = "#/chat";
          }}
        />
      );
    }
    if (tab === "activity") return <ActivityView settings={settings} />;
    if (tab === "about") return <AboutMeView settings={settings} />;
    if (tab === "connectors") return <ConnectorsView settings={settings} onChange={setSettings} />;
    if (tab === "settings") return <SettingsView settings={settings} onChange={setSettings} />;
    return (
      <ChatView
        settings={settings}
        onSettings={setSettings}
        draftPrompt={draft}
        onDraftConsumed={() => setDraft("")}
        libraryAttach={attach}
        onLibraryConsumed={() => setAttach(null)}
      />
    );
  }, [tab, settings, draft, attach]);

  function onAction(helper: Helper, action: HelperAction) {
    setSettings((s) => ({ ...s, activeHelper: helper.id }));
    if (action.navigate) location.hash = action.navigate;
    if (action.run === "mail") location.hash = "#/routines";
    if (action.prompt) {
      location.hash = "#/chat";
      setDraft(action.prompt);
    } else if (!action.navigate && action.run !== "mail") {
      location.hash = "#/chat";
    }
  }

  if (overlay) {
    return (
      <div className="app overlay-app">
        <main>{page}</main>
      </div>
    );
  }

  return (
    <div className="app shell">
      <aside className="sidebar">
        <div className="brand-row">
          <Logo name={settings.botName} avatar={settings.botAvatar} size={36} />
          <div>
            <div className="brand">{settings.botName || "Saathi"}</div>
            <p className="muted brand-sub">Personal companion</p>
          </div>
        </div>
        <nav className="side-nav">
          {TABS.map((item) => (
            <a key={item.id} href={item.hash} className={tab === item.id || (item.id === "more" && MORE.includes(tab)) ? "on" : ""}>
              {t(settings.uiLang, item.id === "connectors" ? "connect" : item.id)}
            </a>
          ))}
          <a href="#/activity" className={tab === "activity" ? "on" : ""}>
            {t(settings.uiLang, "activity")}
          </a>
        </nav>
        {installEvent && (
          <button
            className="primary"
            onClick={async () => {
              await installEvent.prompt();
              setInstallEvent(null);
            }}
          >
            {t(settings.uiLang, "install")}
          </button>
        )}
      </aside>
      <div className="shell-main">
        <header className="topbar only-mobile">
          <div className="brand-row">
            <Logo name={settings.botName} avatar={settings.botAvatar} size={28} />
            <div className="brand">{settings.botName || "Saathi"}</div>
          </div>
        </header>
        <main>{page}</main>
        <nav className="bottom-nav">
          {TABS.map((item) => (
            <a key={item.id} href={item.hash} className={tab === item.id || (item.id === "more" && MORE.includes(tab)) ? "on" : ""}>
              {t(settings.uiLang, item.id === "connectors" ? "connect" : item.id)}
            </a>
          ))}
        </nav>
      </div>
      <MascotLayer
        enabled={settings.helpersEnabled}
        count={settings.helperCount}
        activeId={settings.activeHelper}
        onPick={(id) => setSettings((s) => ({ ...s, activeHelper: id }))}
        onAction={onAction}
      />
    </div>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}
