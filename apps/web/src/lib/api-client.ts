const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

export class ApiError extends Error {
  status: number;
  issues?: { path: string; message: string }[];
  constructor(message: string, status: number, issues?: { path: string; message: string }[]) {
    super(message);
    this.status = status;
    this.issues = issues;
  }
}

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

// The API runs on a free host that sleeps when idle; the first request after
// a nap can take up to a minute and arrives as a network error or a 502/503/504
// from the host's gateway. Retry those instead of showing a failure.
const WAKE_DELAYS_MS = [1500, 3000, 5000, 8000, 10000, 12000, 15000];
const wakeListeners = new Set<(waking: boolean) => void>();
let wakingNow = false;

/** Subscribe to "the server is waking up" state (for a friendly message). */
export function onServerWaking(fn: (waking: boolean) => void) {
  wakeListeners.add(fn);
  fn(wakingNow);
  return () => { wakeListeners.delete(fn); };
}

function setWaking(v: boolean) {
  if (wakingNow === v) return;
  wakingNow = v;
  wakeListeners.forEach((fn) => fn(v));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isGatewayStatus = (s: number) => s === 502 || s === 503 || s === 504;

/** fetch with wake-up retries. Mutating calls are only retried when the
 * connection itself failed (so nothing was processed), never after a gateway
 * status, and only for sign-in/refresh. */
async function fetchWithWake(url: string, init: RequestInit, retryMutations: boolean): Promise<Response> {
  const isRead = !init.method || init.method === "GET";
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, init);
      if (isGatewayStatus(res.status) && isRead && attempt < WAKE_DELAYS_MS.length) {
        setWaking(true);
        await sleep(WAKE_DELAYS_MS[attempt]);
        continue;
      }
      setWaking(false);
      return res;
    } catch (err) {
      const canRetry = (isRead || retryMutations) && attempt < WAKE_DELAYS_MS.length;
      if (!canRetry) { setWaking(false); throw err; }
      setWaking(true);
      await sleep(WAKE_DELAYS_MS[attempt]);
    }
  }
}

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const res = await fetchWithWake(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  }, path.startsWith("/auth/"));

  if (res.status === 401 && retry && path !== "/auth/refresh") {
    // Access token expired — try the httpOnly refresh cookie once.
    const refreshed = await refreshAccessToken();
    if (refreshed) return request<T>(path, options, false);
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body.message || `Request failed (${res.status})`, res.status, body.issues);
  }
  return body as T;
}

export async function refreshAccessToken(): Promise<boolean> {
  try {
    const res = await fetchWithWake(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include" }, true);
    if (!res.ok) return false;
    const body = await res.json();
    setAccessToken(body.accessToken);
    return true;
  } catch {
    return false;
  }
}

export const api = {
  get: <T,>(path: string) => request<T>(path, { method: "GET" }),
  post: <T,>(path: string, data?: unknown) =>
    request<T>(path, { method: "POST", body: data ? JSON.stringify(data) : undefined }),
  patch: <T,>(path: string, data?: unknown) =>
    request<T>(path, { method: "PATCH", body: data ? JSON.stringify(data) : undefined }),
  put: <T,>(path: string, data?: unknown) =>
    request<T>(path, { method: "PUT", body: data ? JSON.stringify(data) : undefined }),
  del: <T,>(path: string) => request<T>(path, { method: "DELETE" }),
};

/** Downloads a binary response (PDF receipts) with the same auth headers as
 * the JSON api client, then triggers a normal browser file-save. */
export async function downloadFile(path: string, filename: string) {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.message || `Download failed (${res.status})`, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
