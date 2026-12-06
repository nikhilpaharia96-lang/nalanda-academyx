import { api } from "./api-client";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Asks permission (must run from a tap), subscribes this browser and tells the server. Throws a readable Error on failure. */
export async function enablePush() {
  const cfg = await api.get<{ enabled: boolean; publicKey: string | null }>("/push/public-key");
  if (!cfg.enabled || !cfg.publicKey) throw new Error("Alerts are not switched on for this school yet.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Alerts were blocked. You can allow them in your browser settings.");
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.publicKey) }));
  await api.post("/push/subscribe", sub.toJSON());
}
