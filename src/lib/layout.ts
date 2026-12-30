import { isDesktopApp } from "./desktop";
import { isNativeApp } from "./native";

export function phoneLayout(): boolean {
  if (isNativeApp()) return true;
  if (isDesktopApp()) return false;
  return window.matchMedia("(max-width: 900px)").matches;
}

export function applyLayoutClass(): boolean {
  const phone = phoneLayout();
  document.documentElement.classList.toggle("layout-phone", phone);
  document.documentElement.classList.toggle("layout-desktop", !phone);
  return phone;
}
