import { overlayDiagnostics, type OverlayStatus } from "./native";
import type { GuideState, GuideStep } from "./guide";

export interface DiagnosticsReport {
  native: boolean;
  status: OverlayStatus;
  crashLog: string;
  steps: GuideStep[];
}

export async function collectDiagnostics(): Promise<DiagnosticsReport> {
  const extra = await overlayDiagnostics();
  const { crashLog = "", ...status } = extra;
  return { native: status.native, status, crashLog, steps: phoneSteps(status, crashLog) };
}

export function diagnosticsPrompt(report: DiagnosticsReport): string {
  const s = report.status;
  return [
    "Phone diagnostics:",
    `native=${s.native}`,
    `overlay=${s.overlayGranted ? "granted" : "missing"}`,
    `notifications=${s.notificationsGranted ? "granted" : "missing"}`,
    `microphone=${s.micGranted ? "granted" : "missing"}`,
    `camera=${s.cameraGranted ? "granted" : "missing"}`,
    `batteryUnrestricted=${s.batteryExempt ? "yes" : "no"}`,
    `overlayRunning=${s.running ? "yes" : "no"}`,
    report.crashLog ? `crash log:\n${report.crashLog}` : "crash log: empty",
  ].join("\n");
}

export function phoneGuide(report: DiagnosticsReport): GuideState {
  return {
    title: "Fix Saathi on this phone",
    steps: report.steps,
    index: 0,
    done: report.steps.map(() => false),
    showAll: false,
    source: "diagnostics",
  };
}

function phoneSteps(status: OverlayStatus, crashLog: string): GuideStep[] {
  const steps: GuideStep[] = [];
  if (!status.overlayGranted) {
    steps.push({
      title: "Allow display over other apps",
      instruction: "Open the overlay permission page and turn on Display over other apps for Saathi. Then come back here.",
      warning: "Without this permission the floating helper cannot appear outside the app.",
      link: { label: "Open overlay settings", url: "#/fix/overlay" },
      check: "Does Saathi now say Display over other apps is allowed?",
    });
  }
  if (!status.notificationsGranted) {
    steps.push({
      title: "Allow notifications",
      instruction: "Allow notifications so Android can keep the floating helper alive with a quiet notice.",
      link: { label: "Open notification settings", url: "#/fix/notifications" },
      check: "Are Saathi notifications allowed?",
    });
  }
  if (!status.batteryExempt) {
    steps.push({
      title: "Keep Saathi awake",
      instruction: "Ask Android to ignore battery optimisation for Saathi so the helper is not killed in the background.",
      tip: "Some phones also need Autostart or Unrestricted battery in the app battery page.",
      link: { label: "Open battery settings", url: "#/fix/battery" },
    });
  }
  if (!status.micGranted) {
    steps.push({
      title: "Allow the microphone",
      instruction: "Allow the microphone if you want to talk from the floating chat.",
      link: { label: "Open app settings", url: "#/fix/app" },
    });
  }
  steps.push({
    title: "Start the floating helper",
    instruction: "Open Phone overlay settings and tap Start overlay helpers. Leave the app. A small bubble should sit on the home screen.",
    tip: "Drag the bubble to move it. Drop it on the × at the bottom to hide it.",
    link: { label: "Open overlay setup", url: "#/overlay-setup" },
    check: "Can you see and drag the bubble over the home screen?",
  });
  steps.push({
    title: "Open chat and type",
    instruction: "Tap the bubble. A chat panel should open above the keyboard. Type a message and send it.",
    warning: "If the keyboard covers the box, close the panel and open it again after updating Saathi.",
    check: "Could you type in the floating chat?",
  });
  if (crashLog) {
    steps.push({
      title: "Read the crash log",
      instruction: "Saathi saved a crash log on this phone. Share the last lines if the helper still disappears.",
      tip: crashLog.slice(-280),
    });
  }
  return steps;
}
