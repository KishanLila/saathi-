export function isDesktopApp(): boolean {
  return Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isDesktopApp()) return null;
  const api = (window as unknown as { __TAURI__?: { core?: { invoke: (c: string, a?: Record<string, unknown>) => Promise<T> } } }).__TAURI__;
  if (api?.core?.invoke) return api.core.invoke(cmd, args);
  const internals = window.__TAURI_INTERNALS__ as { invoke?: (c: string, a?: Record<string, unknown>) => Promise<T> } | undefined;
  if (internals?.invoke) return internals.invoke(cmd, args);
  return null;
}

export async function setAutostart(enabled: boolean): Promise<void> {
  await invoke("set_autostart", { enabled });
}

export async function notifyDesktop(title: string, body: string): Promise<void> {
  if (isDesktopApp()) {
    await invoke("notify", { title, body });
    return;
  }
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body });
  }
}

export async function setClickThrough(ignore: boolean): Promise<void> {
  await invoke("set_click_through", { ignore });
}

export async function openMainWindow(hash: string): Promise<void> {
  await invoke("open_main", { hash });
}

export async function captureDesktopScreen(): Promise<string> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  const track = stream.getVideoTracks()[0];
  const video = document.createElement("video");
  video.srcObject = stream;
  await video.play();
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth || 1280;
  canvas.height = video.videoHeight || 720;
  canvas.getContext("2d")?.drawImage(video, 0, 0);
  track.stop();
  stream.getTracks().forEach((item) => item.stop());
  return canvas.toDataURL("image/png");
}
