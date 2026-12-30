export const TARGET_FPS = 30;
export const FRAME_MS = 1000 / TARGET_FPS;

let webglProbe: boolean | null = null;

export function webglAvailable(): boolean {
  if (webglProbe !== null) return webglProbe;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    webglProbe = Boolean(gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return webglProbe;
  } catch {
    webglProbe = false;
    return false;
  }
}

export function liteCharacters(lite2d: boolean): boolean {
  return lite2d || !webglAvailable();
}

type BatteryLike = {
  charging: boolean;
  level: number;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
};

export function watchPerformancePause(onChange: (paused: boolean) => void): () => void {
  let battery: BatteryLike | null = null;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  const emit = () => {
    const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    const lowBattery = Boolean(battery && !battery.charging && battery.level <= 0.2);
    onChange(document.hidden || reduced.matches || saveData || lowBattery);
  };

  const onBattery = () => emit();
  document.addEventListener("visibilitychange", emit);
  reduced.addEventListener("change", emit);
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
  void nav.getBattery?.().then((value) => {
    battery = value;
    battery.addEventListener("levelchange", onBattery);
    battery.addEventListener("chargingchange", onBattery);
    emit();
  }).catch(() => emit());
  emit();

  return () => {
    document.removeEventListener("visibilitychange", emit);
    reduced.removeEventListener("change", emit);
    battery?.removeEventListener("levelchange", onBattery);
    battery?.removeEventListener("chargingchange", onBattery);
  };
}
