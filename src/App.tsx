import { useEffect, useMemo, useState } from "react";
import { AboutMeView } from "./components/AboutMeView";
import { ActivityView } from "./components/ActivityView";
import { BillsView } from "./components/BillsView";
import { ChatHistory } from "./components/ChatHistory";
import { ChatView } from "./components/ChatView";
import { DesktopOverlay } from "./components/DesktopOverlay";
import { DetailsPane } from "./components/DetailsPane";
import { GovtView } from "./components/GovtView";
import { LibraryView } from "./components/LibraryView";
import { MarketsView } from "./components/MarketsView";
import { MoreView } from "./components/MoreView";
import { NotesView } from "./components/NotesView";
import { OccasionsView } from "./components/OccasionsView";
import { OverlayChat } from "./components/OverlayChat";
import { OverlaySetup } from "./components/OverlaySetup";
import { ParcelsView } from "./components/ParcelsView";
import { PhoneBotProfile } from "./components/PhoneBotProfile";
import { PhoneHome } from "./components/PhoneHome";
import { PhoneSettings } from "./components/PhoneSettings";
import { PhoneSettingsPage } from "./components/PhoneSettingsPage";
import { PluginsPage } from "./components/PluginsPage";
import { PricesView } from "./components/PricesView";
import { RoutinesView } from "./components/RoutinesView";
import { ScannerView } from "./components/ScannerView";
import { ScreenView } from "./components/ScreenView";
import { SettingsDialog } from "./components/SettingsDialog";
import { SignInView } from "./components/SignInView";
import { SkillsView } from "./components/SkillsView";
import { StudyView } from "./components/StudyView";
import { TrainsView } from "./components/TrainsView";
import { WhatsAppView } from "./components/WhatsAppView";
import { loadAccount, needsSignIn, saveAccount } from "./lib/account";
import { loadRememberedSession, clearRememberedSession } from "./lib/secureSession";
import { botById, createBot, createGroup, hiddenBots, loadBots, patchBot, saveBots, visibleBots, type SaathiBot } from "./lib/bots";
import { PointChat } from "./components/PointChat";
import { isDesktopApp, notifyDesktop, openMainWindow } from "./lib/desktop";
import { emitHelperEvent } from "./lib/events";
import { deleteChat, listChats, saveChat } from "./lib/db";
import { UndoSnackbar } from "./components/UndoSnackbar";
import { loadChallenges, loadParcels, loadResults } from "./lib/github";
import { uid } from "./lib/ids";
import type { LibraryFile } from "./lib/library";
import { isNativeApp, openFixLink, overlayStatus, permissionsOnboarded, startOverlay, stopOverlay, syncOverlay } from "./lib/native";
import { PermissionBanner, PermissionSettings, PermissionWizard, criticalBannerSeen, markCriticalBannerSeen } from "./components/PermissionFlow";
import { storeChatSummary } from "./lib/memory";
import { loadSettings, saveSettings } from "./lib/settings";
import { freeQuotaPercent } from "./lib/usage";
import { ensureNotifyPermission } from "./lib/notes";
import { syncAccount } from "./lib/sync";
import { applyTheme } from "./lib/theme";
import { applyLayoutClass, phoneLayout } from "./lib/layout";
import { Logo } from "./components/Logo";
import { BotFace } from "./mascots/Avatar";
import { MascotLayer } from "./mascots/MascotLayer";
import type { Helper, HelperAction } from "./mascots/cast";
import type { AppSettings, ChatThread } from "./types";

const MORE = ["markets", "trains", "notes", "study", "govt", "bills", "prices", "scan", "whatsapp", "occasions", "screen"];
const PAGES = ["chat", "home", "plugins", "connectors", "skills", "library", "routines", "parcels", "more", "about", "settings", "activity", "profile", "point-chat", ...MORE];

function currentTab(): string {
  const hash = location.hash.replace("#/", "") || "";
  if (hash.startsWith("overlay") || hash.startsWith("fix/") || hash === "desktop-overlay" || hash === "android-characters") return hash;
  if (!hash) return phoneLayout() ? "home" : "chat";
  if (hash === "settings" || hash.startsWith("settings/")) return "settings";
  return PAGES.includes(hash) ? hash : "chat";
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [bots, setBots] = useState<SaathiBot[]>(() => loadBots(loadSettings().botName));
  const [tab, setTab] = useState(currentTab);
  const [hashTick, setHashTick] = useState(0);
  const [draft, setDraft] = useState("");
  const [attach, setAttach] = useState<LibraryFile | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"General" | "Account" | "Usage" | "Bot" | "Permissions" | "Vault">("General");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [botMenu, setBotMenu] = useState<{ bot: SaathiBot; x: number; y: number } | null>(null);
  const [compact, setCompact] = useState(false);
  const [jump, setJump] = useState(false);
  const [query, setQuery] = useState("");
  const [mobile, setMobile] = useState(() => phoneLayout());
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [chatMore, setChatMore] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(260);
  const [detailsWidth, setDetailsWidth] = useState(340);
  const [dragBot, setDragBot] = useState("");
  const [signedGate, setSignedGate] = useState(() => needsSignIn());
  const [sessionReady, setSessionReady] = useState(() => !needsSignIn());
  const [permissionGate, setPermissionGate] = useState(() => isNativeApp() && !permissionsOnboarded());
  const [permissionSettingsOpen, setPermissionSettingsOpen] = useState(false);
  const [permissionBanner, setPermissionBanner] = useState(false);
  const [locked, setLocked] = useState(() => loadSettings().appLock);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [chatsReady, setChatsReady] = useState(false);
  const [activeChatId, setActiveChatId] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [, setLangTick] = useState(0);

  const safeBots = bots.length ? bots : loadBots(settings.botName);
  const activeBot = botById(safeBots, settings.activeBotId);

  useEffect(() => {
    const load = () => {
      void listChats().then((rows) => {
        setChats(rows);
        setChatsReady(true);
        setActiveChatId((current) => {
          const opened = localStorage.getItem("saathi.openChat");
          if (opened && rows.some((chat) => chat.id === opened)) {
            localStorage.removeItem("saathi.openChat");
            return opened;
          }
          const botId = settings.activeBotId || "saathi";
          if (current && rows.some((chat) => chat.id === current && (chat.botId || "saathi") === botId)) return current;
          return rows.find((chat) => (chat.botId || "saathi") === botId && !chat.archived)?.id || "";
        });
      });
    };
    load();
    window.addEventListener("saathi-chats", load);
    window.addEventListener("saathi-synced", load);
    return () => {
      window.removeEventListener("saathi-chats", load);
      window.removeEventListener("saathi-synced", load);
    };
  }, [settings.activeBotId]);

  useEffect(() => {
    let startX = 0;
    const onStart = (event: TouchEvent) => {
      startX = event.touches[0]?.clientX || 0;
    };
    const onEnd = (event: TouchEvent) => {
      const endX = event.changedTouches[0]?.clientX || 0;
      if (startX < 28 && endX - startX > 60) setHistoryOpen(true);
      if (historyOpen && startX - endX > 60) setHistoryOpen(false);
    };
    window.addEventListener("touchstart", onStart);
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
    };
  }, [historyOpen]);

  useEffect(() => {
    const take = () => {
      const pending = localStorage.getItem("saathi.draft");
      if (!pending) return;
      localStorage.removeItem("saathi.draft");
      setDraft(pending);
      if (location.hash !== "#/chat") location.hash = "#/chat";
    };
    take();
    window.addEventListener("focus", take);
    window.addEventListener("saathi-draft", take);
    return () => {
      window.removeEventListener("focus", take);
      window.removeEventListener("saathi-draft", take);
    };
  }, [tab]);

  useEffect(() => {
    if (!isNativeApp() || permissionGate || signedGate || !permissionsOnboarded() || criticalBannerSeen()) return;
    void overlayStatus().then((status) => {
      if (!status.overlayGranted || !status.notificationsGranted) setPermissionBanner(true);
    }).catch(() => undefined);
  }, [permissionGate, signedGate]);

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
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setMobile(applyLayoutClass());
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const onHash = () => {
      const next = currentTab();
      setTab(next);
      setHashTick((n) => n + 1);
      window.scrollTo(0, 0);
      if (next === "settings" && !phoneLayout()) setSettingsOpen(true);
    };
    const onLang = () => setLangTick((n) => n + 1);
    const onBots = () => setBots(loadBots(settings.botName));
    const onSynced = () => {
      setSettings(loadSettings());
      setBots(loadBots(loadSettings().botName));
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("lumen-lang", onLang);
    window.addEventListener("saathi-bots", onBots);
    window.addEventListener("saathi-synced", onSynced);
    if (!location.hash) location.hash = phoneLayout() ? "#/home" : "#/chat";
    document.documentElement.lang = settings.uiLang === "auto" ? "en" : settings.uiLang;
    document.title = settings.botName || "Saathi";
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("lumen-lang", onLang);
      window.removeEventListener("saathi-bots", onBots);
      window.removeEventListener("saathi-synced", onSynced);
    };
  }, [settings.uiLang, settings.botName]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.ctrlKey || event.metaKey;
      if (meta && event.key === ",") {
        event.preventDefault();
        if (phoneLayout() || isNativeApp()) location.hash = "#/settings";
        else setSettingsOpen(true);
      }
      if (meta && event.shiftKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        addGroup();
      } else if (meta && event.key.toLowerCase() === "n") {
        event.preventDefault();
        addBot();
      }
      if (event.altKey && event.code === "Space") {
        event.preventDefault();
        location.hash = "#/point-chat";
      }
      if (meta && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setJump(true);
      }
      if (meta && event.altKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setDetailsOpen((v) => !v);
      }
      if (meta && event.key.toLowerCase() === "b" && !event.altKey) {
        event.preventDefault();
        setCompact((v) => !v);
      }
      if (meta && event.shiftKey && event.key.toLowerCase() === "m") {
        event.preventDefault();
        location.hash = "#/plugins";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    const toggle = () => setSettings((current) => ({ ...current, helpersEnabled: !current.helpersEnabled }));
    window.addEventListener("saathi-toggle-roam", toggle);
    return () => window.removeEventListener("saathi-toggle-roam", toggle);
  }, []);

  useEffect(() => {
    if (!needsSignIn()) {
      setSessionReady(true);
      return;
    }
    void loadRememberedSession().then((bundle) => {
      if (!bundle) {
        setSessionReady(true);
        return;
      }
      setSettings((current) => ({
        ...current,
        githubOwner: bundle.githubOwner,
        githubRepo: bundle.githubRepo,
        githubBranch: bundle.githubBranch || current.githubBranch,
        githubToken: bundle.githubToken,
        resultsPassphrase: bundle.syncPassphrase,
      }));
      saveAccount({ ...loadAccount(), signedIn: true, localOnly: false });
      setSignedGate(false);
      setSessionReady(true);
    }).catch(() => setSessionReady(true));
  }, []);

  useEffect(() => {
    const account = loadAccount();
    if (!account.signedIn || !settings.resultsPassphrase || !settings.githubToken) return;
    let syncing = false;
    let soon = 0;
    const run = () => {
      if (syncing) return;
      syncing = true;
      void syncAccount(settings, settings.resultsPassphrase).catch(() => {}).finally(() => {
        syncing = false;
      });
    };
    const schedule = () => {
      if (syncing) return;
      window.clearTimeout(soon);
      soon = window.setTimeout(run, 1200);
    };
    run();
    const timer = window.setInterval(run, 45000);
    window.addEventListener("saathi-chats", schedule);
    window.addEventListener("lumen-profile", schedule);
    window.addEventListener("saathi-bots", schedule);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(soon);
      window.removeEventListener("saathi-chats", schedule);
      window.removeEventListener("lumen-profile", schedule);
      window.removeEventListener("saathi-bots", schedule);
    };
  }, [settings]);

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
          if (lastResult) {
            emitHelperEvent({ kind: top.kind, title: top.title, ok: top.status === "ok" });
            void notifyDesktop(top.title, top.body.slice(0, 140));
          }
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

  function commitBots(next: SaathiBot[]) {
    saveBots(next);
    setBots(next);
  }

  async function startChat() {
    const chat: ChatThread = {
      id: uid("chat"),
      title: "New chat",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      botId: activeBot.id,
    };
    await saveChat(chat);
    setActiveChatId(chat.id);
    setHistoryOpen(false);
    location.hash = "#/chat";
  }

  function addBot() {
    const bot = createBot("New bot", "raja");
    commitBots([...bots, bot]);
    setSettings((s) => ({ ...s, activeBotId: bot.id, activeHelper: bot.characterId }));
    location.hash = "#/chat";
  }

  function addGroup() {
    const members = visibleBots(bots).filter((bot) => bot.kind !== "group").slice(0, 3).map((bot) => bot.id);
    const group = createGroup("Group chat", members);
    commitBots([...bots, group]);
    setSettings((s) => ({ ...s, activeBotId: group.id }));
    location.hash = "#/chat";
  }

  function openBot(bot: SaathiBot) {
    setSettings((s) => ({ ...s, activeBotId: bot.id, activeHelper: bot.characterId }));
    commitBots(patchBot(bots, bot.id, { unread: false }));
    setHistoryOpen(false);
    location.hash = "#/chat";
  }

  const overlay = tab.startsWith("overlay") || tab === "desktop-overlay" || tab === "android-characters";
  const page = useMemo(() => {
    if (tab.startsWith("fix/")) {
      const kind = tab.slice(4) || "app";
      void openFixLink(kind);
      return <OverlaySetup settings={settings} onChange={setSettings} />;
    }
    if (tab.startsWith("overlay-setup")) return <OverlaySetup settings={settings} onChange={setSettings} />;
    if (tab.startsWith("overlay")) return <OverlayChat settings={settings} onSettings={setSettings} />;
    if (tab === "home") {
      return (
        <PhoneHome
          bots={bots}
          query={query}
          onQuery={setQuery}
          onOpen={openBot}
          onNew={addBot}
          onGroup={addGroup}
          onPatch={(id, partial) => commitBots(patchBot(bots, id, partial))}
          onDelete={(id) => commitBots(bots.filter((bot) => bot.id !== id || bot.main))}
        />
      );
    }
    if (tab === "profile") {
      return (
        <PhoneBotProfile
          bot={activeBot}
          settings={settings}
          onBack={() => {
            location.hash = "#/chat";
          }}
          onBot={(next) => commitBots(bots.map((bot) => (bot.id === next.id ? next : bot)))}
          onDuplicate={(bot) => {
            commitBots([...bots, bot]);
            setSettings((s) => ({ ...s, activeBotId: bot.id, activeHelper: bot.characterId }));
            location.hash = "#/chat";
          }}
          onHide={() => {
            commitBots(patchBot(bots, activeBot.id, { hidden: true }));
            location.hash = "#/home";
          }}
          onDelete={() => {
            if (activeBot.main) return;
            commitBots(bots.filter((bot) => bot.id !== activeBot.id));
            location.hash = "#/home";
          }}
          onOpen={(row) => {
            if (row === "add-routine") {
              setDraft("Set up a routine to ");
              location.hash = "#/chat";
            }
            if (row === "routines") location.hash = "#/routines";
            if (row === "library") location.hash = "#/library";
            if (row === "computer" || row === "jobs") location.hash = "#/activity";
            if (row === "skills") location.hash = "#/skills";
            if (row === "telegram") {
              setSettingsTab("Bot");
              if (phoneLayout() || isNativeApp()) location.hash = "#/settings";
              else setSettingsOpen(true);
            }
          }}
        />
      );
    }
    if (tab === "settings" && mobile) {
      const page = location.hash.replace("#/", "").split("/")[1] || "";
      if (page === "permissions") {
        return <PermissionSettings settings={settings} onSettings={setSettings} onClose={() => { location.hash = "#/settings"; }} />;
      }
      if (page) {
        return (
          <PhoneSettingsPage
            page={page}
            settings={settings}
            onChange={setSettings}
            onBack={() => { location.hash = "#/settings"; }}
            onSignedOut={() => {
              setSignedGate(true);
              location.hash = "#/settings";
            }}
          />
        );
      }
      return (
        <PhoneSettings
          settings={settings}
          usagePercent={freeQuotaPercent()}
          onClose={() => {
            location.hash = "#/home";
          }}
          onToggle={(key) => {
            setSettings((s) => {
              const next = { ...s, [key]: !s[key] };
              if (key === "haptics" && next.haptics) navigator.vibrate?.(12);
              if (key === "notificationsOn" && next.notificationsOn) void ensureNotifyPermission();
              if (key === "appLock") setLocked(false);
              return next;
            });
          }}
          onPatch={(partial) => setSettings((s) => ({ ...s, ...partial }))}
          onOpen={(id) => {
            location.hash = `#/settings/${id}`;
          }}
        />
      );
    }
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
    if (tab === "point-chat") return <PointChat settings={settings} onClose={() => { location.hash = "#/chat"; }} />;
    if (tab === "about") return <AboutMeView settings={settings} />;
    if (tab === "plugins" || tab === "connectors") return <PluginsPage settings={settings} onChange={setSettings} />;
    return (
      <ChatView
        settings={settings}
        bot={activeBot}
        bots={bots}
        onSettings={setSettings}
        draftPrompt={draft}
        onDraftConsumed={() => setDraft("")}
        libraryAttach={attach}
        onLibraryConsumed={() => setAttach(null)}
        onOpenDetails={() => (mobile ? (location.hash = "#/profile") : setDetailsOpen(true))}
        onOpenHistory={() => setHistoryOpen(true)}
        selectedChatId={activeChatId}
        onChatId={setActiveChatId}
      />
    );
  }, [tab, settings, draft, attach, bots, activeBot, query, mobile, activeChatId, hashTick]);

  function onAction(helper: Helper, action: HelperAction) {
    setSettings((s) => ({ ...s, activeHelper: helper.id }));
    if (action.navigate) location.hash = action.navigate;
    if (action.run === "mail") location.hash = "#/routines";
    if (action.run === "settings") {
      if (phoneLayout() || isNativeApp()) location.hash = "#/settings";
      else setSettingsOpen(true);
    }
    if (action.prompt) {
      location.hash = "#/chat";
      setDraft(action.prompt);
    } else if (!action.navigate && action.run !== "mail") {
      location.hash = "#/chat";
    }
  }

  if (tab === "android-characters") {
    document.documentElement.classList.add("android-characters");
    return (
      <MascotLayer
        enabled={settings.helpersEnabled}
        count={settings.helperCount}
        activeId={settings.activeHelper}
        lite={settings.lite2d}
        onPick={(id) => setSettings((s) => ({ ...s, activeHelper: id }))}
        onAction={onAction}
      />
    );
  }

  if (tab === "desktop-overlay") {
    return (
      <DesktopOverlay
        settings={settings}
        enabled={settings.helpersEnabled}
        count={settings.helperCount}
        activeId={settings.activeHelper}
        lite={settings.lite2d}
        onPick={(id) => setSettings((s) => ({ ...s, activeHelper: id }))}
        onAction={(helper, action) => {
          setSettings((s) => ({ ...s, activeHelper: helper.id }));
          if (action.prompt) localStorage.setItem("saathi.draft", action.prompt);
          const hash = action.navigate || (action.run === "mail" ? "#/routines" : action.run === "settings" ? "#/settings" : "#/chat");
          void openMainWindow(hash);
        }}
      />
    );
  }

  if (overlay) {
    return (
      <div className="app overlay-app">
        <main>{page}</main>
      </div>
    );
  }

  if (permissionGate) {
    return (
      <PermissionWizard
        settings={settings}
        onSettings={setSettings}
        onDone={() => setPermissionGate(false)}
      />
    );
  }

  if (permissionSettingsOpen) {
    return (
      <PermissionSettings
        settings={settings}
        onSettings={setSettings}
        onClose={() => setPermissionSettingsOpen(false)}
      />
    );
  }

  if (!sessionReady) {
    return (
      <div className="signin">
        <p className="muted">Opening Saathi…</p>
      </div>
    );
  }

  if (signedGate) {
    return (
      <SignInView
        settings={settings}
        onSettings={setSettings}
        onDone={() => setSignedGate(false)}
      />
    );
  }

  if (locked && settings.appLock) {
    return (
      <div className="app lock-screen">
        <strong>Saathi is locked</strong>
        <p className="muted">Approve with your fingerprint, face, or screen lock.</p>
        <button className="primary" onClick={() => {
          void unlockApp().then((ok) => {
            if (ok) setLocked(false);
          });
        }}>Unlock</button>
      </div>
    );
  }

  return (
    <div className={`app shell ${compact ? "compact" : ""} ${detailsOpen ? "with-details" : ""}`} style={{ ["--sidebar-w" as string]: `${sidebarWidth}px`, ["--details-w" as string]: `${detailsWidth}px` }}>
      <aside className={`sidebar gb-sidebar ${historyOpen ? "open" : ""}`}>
        {mobile && (
          <button className="icon-btn sidebar-close" onClick={() => setHistoryOpen(false)} aria-label="Close chat history">Close</button>
        )}
        <div className="brand-row">
          <Logo name={settings.botName} avatar={settings.botAvatar} size={32} />
          {!compact && <div className="brand">{settings.botName || "Saathi"}</div>}
          <button className="icon-btn" onClick={addBot} aria-label="New Bot">+</button>
          <button className="icon-btn" onClick={addGroup} aria-label="New group chat">⧉</button>
        </div>
        <input className="gb-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" />
        <nav
          className="gb-bots"
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragBot) commitBots(patchBot(bots, dragBot, { hidden: false }));
            setDragBot("");
          }}
        >
          {visibleBots(bots)
            .filter((bot) => !query || bot.name.toLowerCase().includes(query.toLowerCase()))
            .map((bot) => (
              <button
                key={bot.id}
                className={`gb-bot ${bot.id === activeBot.id && tab === "chat" ? "on" : ""}`}
                draggable
                onDragStart={() => setDragBot(bot.id)}
                onClick={() => openBot(bot)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setBotMenu({ bot, x: e.clientX, y: e.clientY });
                }}
              >
                <BotFace name={bot.name} avatar={bot.avatar || (bot.main ? settings.botAvatar : "")} characterId={bot.characterId} size={28} lite={settings.lite2d} mood={bot.id === activeBot.id ? "idle" : "idle"} />
                {!compact && (
                  <span>
                    <strong>{bot.pinned ? "📌 " : ""}{bot.name}{bot.unread ? " •" : ""}</strong>
                    <em>{bot.description}</em>
                  </span>
                )}
              </button>
            ))}
        </nav>
        {(!compact || mobile) && (
          <ChatHistory
            chats={chats}
            botId={activeBot.id}
            activeId={activeChatId}
            onNew={() => void startChat()}
            onOpen={(chat) => {
              setActiveChatId(chat.id);
              setHistoryOpen(false);
              location.hash = "#/chat";
            }}
            onChange={(chat) => void saveChat(chat).then(() => storeChatSummary(chat))}
            loading={!chatsReady}
            onDelete={(id) => void deleteChat(id)}
          />
        )}
        <div
          className="gb-hidden"
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragBot) commitBots(patchBot(bots, dragBot, { hidden: true }));
            setDragBot("");
          }}
        >
          <p className="muted">Hidden Bots</p>
          {hiddenBots(bots).map((bot) => (
            <button
              key={bot.id}
              draggable
              onDragStart={() => setDragBot(bot.id)}
              onClick={() => commitBots(patchBot(bots, bot.id, { hidden: false }))}
            >
              {bot.name} · Unhide
            </button>
          ))}
        </div>
        <div
          className="pane-resizer sidebar-resizer"
          onDoubleClick={() => setSidebarWidth(260)}
          onPointerDown={(e) => {
            const start = e.clientX;
            const base = sidebarWidth;
            const move = (ev: PointerEvent) => setSidebarWidth(Math.min(420, Math.max(180, base + ev.clientX - start)));
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
        />
        <button className="gb-connect" onClick={() => { location.hash = "#/plugins"; }}>Connect apps</button>
        {installEvent && (
          <button className="primary" onClick={async () => { await installEvent.prompt(); setInstallEvent(null); }}>
            Install app
          </button>
        )}
        <button className="gb-account" onClick={() => setAccountOpen((v) => !v)}>
          {settings.displayName}
        </button>
        {accountOpen && (
          <div className="gb-account-menu">
            <button onClick={() => { setAccountOpen(false); if (phoneLayout() || isNativeApp()) location.hash = "#/settings/usage"; else { setSettingsTab("Usage"); setSettingsOpen(true); } }}>Weekly usage</button>
            <button onClick={() => { location.hash = "#/overlay-setup"; setAccountOpen(false); }}>Get the mobile app</button>
            <button onClick={() => { setAccountOpen(false); if (phoneLayout() || isNativeApp()) location.hash = "#/settings"; else { setSettingsTab("General"); setSettingsOpen(true); } }}>Settings</button>
            <button onClick={() => setMoreOpen((v) => !v)}>More</button>
            {moreOpen && (
              <div className="gb-more">
                <button onClick={() => alert("Saathi 1.0.0")}>Changelog</button>
                <button onClick={() => alert("See the README for setup, Windows install, and sync.")}>Help center</button>
                <button onClick={() => alert("Ctrl+, Settings · Ctrl+N New Bot · Ctrl+Shift+N New group · Alt+Space Point and Chat · Ctrl+K Jump · Ctrl+Alt+B Details · Ctrl+B compact sidebar")}>Keyboard shortcuts</button>
                <button onClick={() => alert("Send feedback from your GitHub repository issues if you keep one.")}>Send feedback</button>
                <button onClick={() => alert("Saathi is a personal companion. Helpers: Raja the robot tiger, Gaju the robot baby elephant, Mira the robot peacock, Pando the robot red panda, and Ullu the robot owl.")}>About</button>
              </div>
            )}
            <button onClick={() => { setAccountOpen(false); if (phoneLayout() || isNativeApp()) location.hash = "#/settings/account"; else { setSettingsTab("Account"); setSettingsOpen(true); } }}>Add account</button>
            <button onClick={() => { setAccountOpen(false); setSignOutOpen(true); }}>Sign out</button>
          </div>
        )}
      </aside>
      <div className={`shell-main ${tab === "chat" || tab === "settings" || tab === "profile" || tab === "home" ? "immersive" : ""}`}>
        {!(mobile && (tab === "chat" || tab === "settings" || tab === "profile" || tab === "home")) && (
        <header className="topbar only-mobile">
          <button className="icon-btn" onClick={() => setHistoryOpen(true)} aria-label="Chat history">☰</button>
          <button className="topbar-title" onClick={() => { location.hash = tab === "chat" ? "#/profile" : tab === "home" ? "#/settings" : "#/chat"; }}>
            {tab === "home" ? settings.botName : tab === "chat" ? activeBot.name : "Back"}
          </button>
          {tab === "chat" ? (
            <button className="icon-btn" onClick={() => setChatMore((v) => !v)} aria-label="More">More</button>
          ) : (
            <button className="icon-btn" onClick={() => { location.hash = "#/settings"; }}>Settings</button>
          )}
        </header>
        )}
        {chatMore && mobile && tab === "chat" && (
          <div className="gb-account-menu phone-more" onClick={() => setChatMore(false)}>
            <button onClick={() => { location.hash = "#/profile"; setChatMore(false); }}>View profile</button>
            <button onClick={() => { setHistoryOpen(true); setChatMore(false); }}>Chat history</button>
            <button onClick={() => { location.hash = "#/settings"; setChatMore(false); }}>Settings</button>
          </div>
        )}
        <main>{page}</main>
      </div>
      {historyOpen && mobile && (
        <div className="history-drawer-backdrop" onClick={() => setHistoryOpen(false)} />
      )}
      {detailsOpen && !mobile && (
        <DetailsPane
          settings={settings}
          bot={activeBot}
          onBot={(next) => commitBots(bots.map((bot) => (bot.id === next.id ? next : bot)))}
          onClose={() => setDetailsOpen(false)}
          onDuplicate={(bot) => {
            commitBots([...bots, bot]);
            setDetailsOpen(false);
          }}
          onHide={() => {
            commitBots(patchBot(bots, activeBot.id, { hidden: true }));
            setDetailsOpen(false);
          }}
          onDelete={() => {
            if (activeBot.main) return;
            commitBots(bots.filter((bot) => bot.id !== activeBot.id));
            setDetailsOpen(false);
          }}
        />
      )}
      <UndoSnackbar />
      {detailsOpen && !mobile && (
        <div
          className="pane-resizer details-resizer"
          onDoubleClick={() => setDetailsWidth(340)}
          onPointerDown={(e) => {
            const start = e.clientX;
            const base = detailsWidth;
            const move = (ev: PointerEvent) => setDetailsWidth(Math.min(520, Math.max(260, base - (ev.clientX - start))));
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
        />
      )}
      {settingsOpen && !mobile && !isNativeApp() && (
        <SettingsDialog
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
          initialTab={settingsTab}
          onSignedOut={() => {
            setSettingsOpen(false);
            setSignedGate(true);
          }}
        />
      )}
      {botMenu && (
        <div className="gb-menu" style={{ left: botMenu.x, top: botMenu.y }} onClick={() => setBotMenu(null)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => { commitBots(patchBot(bots, botMenu.bot.id, { pinned: !botMenu.bot.pinned })); setBotMenu(null); }}>{botMenu.bot.pinned ? "Unpin" : "Pin"}</button>
            <button onClick={() => { commitBots(patchBot(bots, botMenu.bot.id, { pinned: true })); setBotMenu(null); }}>Move to new section</button>
            <button onClick={() => { commitBots(patchBot(bots, botMenu.bot.id, { unread: true })); setBotMenu(null); }}>Mark as unread</button>
            <button onClick={() => { void navigator.clipboard.writeText(botMenu.bot.id); setBotMenu(null); }}>Copy conversation ID</button>
            <button onClick={() => { commitBots(patchBot(bots, botMenu.bot.id, { hidden: true })); setBotMenu(null); }}>Hide from sidebar</button>
            {!botMenu.bot.main && <button onClick={() => { commitBots(bots.filter((bot) => bot.id !== botMenu.bot.id)); setBotMenu(null); }}>Delete</button>}
          </div>
        </div>
      )}
      {signOutOpen && (
        <div className="gb-dialog-backdrop" onClick={() => setSignOutOpen(false)}>
          <div className="card confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <strong>Sign out?</strong>
            <p className="muted">This device will stop syncing until you sign in again.</p>
            <div className="row-actions">
              <button onClick={() => setSignOutOpen(false)}>Cancel</button>
              <button className="primary" onClick={() => {
                saveAccount({ ...loadAccount(), signedIn: false, localOnly: false });
                void clearRememberedSession();
                setSettings((s) => ({ ...s, githubToken: "", resultsPassphrase: "" }));
                setSignOutOpen(false);
                setSignedGate(true);
              }}>Sign out</button>
            </div>
          </div>
        </div>
      )}
      {jump && (
        <div className="gb-dialog-backdrop" onClick={() => setJump(false)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <strong>Jump to</strong>
            {visibleBots(bots).map((bot) => (
              <button key={bot.id} onClick={() => { openBot(bot); setJump(false); }}>{bot.name}</button>
            ))}
          </div>
        </div>
      )}
      {permissionBanner && (
        <PermissionBanner
          onOpen={() => {
            markCriticalBannerSeen();
            setPermissionBanner(false);
            setPermissionSettingsOpen(true);
          }}
          onDismiss={() => {
            markCriticalBannerSeen();
            setPermissionBanner(false);
          }}
        />
      )}
      {!settingsOpen && !detailsOpen && tab !== "settings" && tab !== "profile" && tab !== "chat" && !isDesktopApp() && (
        <MascotLayer
          enabled={settings.helpersEnabled}
          count={settings.helperCount}
          activeId={settings.activeHelper}
          lite={settings.lite2d}
          onPick={(id) => setSettings((s) => ({ ...s, activeHelper: id }))}
          onAction={onAction}
        />
      )}
      {!settingsOpen && !detailsOpen && isDesktopApp() && settings.helpersEnabled && (
        <MascotLayer
          enabled={settings.helpersEnabled}
          count={settings.helperCount}
          activeId={settings.activeHelper}
          lite={settings.lite2d}
          onPick={(id) => setSettings((s) => ({ ...s, activeHelper: id }))}
          onAction={onAction}
        />
      )}
    </div>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

async function unlockApp(): Promise<boolean> {
  try {
    if (window.PublicKeyCredential && navigator.credentials?.get) {
      await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          timeout: 60000,
          userVerification: "required",
        },
      });
      return true;
    }
  } catch {
    /* fall through to a local confirm when no passkey is registered yet */
  }
  return confirm("Unlock Saathi on this device?");
}
