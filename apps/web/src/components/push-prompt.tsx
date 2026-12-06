"use client";

import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api-client";
import { currentSubscription, enablePush, pushSupported } from "@/lib/push";

const DISMISS_KEY = "push-prompt-dismissed";

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * One-time banner asking to turn on free phone alerts (absent, fees, notices).
 * Shows only where it can work, and never after the person says "Not now".
 */
export function PushPrompt() {
  const { user } = useAuth();
  const [mode, setMode] = useState<"hidden" | "ask" | "ios">("hidden");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || readDismissed()) return;
    let cancelled = false;
    (async () => {
      const ua = navigator.userAgent;
      const isIos = /iPhone|iPad|iPod/.test(ua);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
      if (!pushSupported()) {
        if (isIos && !standalone && !cancelled) setMode("ios");
        return;
      }
      if (Notification.permission === "denied") return;
      const cfg = await api.get<{ enabled: boolean }>("/push/public-key").catch(() => ({ enabled: false }));
      if (!cfg.enabled) return;
      const existing = await currentSubscription();
      if (existing && Notification.permission === "granted") {
        // Re-send quietly so this account owns the subscription after sign-in changes on a shared phone.
        api.post("/push/subscribe", existing.toJSON()).catch(() => {});
        return;
      }
      if (!cancelled) setMode("ask");
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (mode === "hidden") return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* private window: it will simply show again next time */
    }
    setMode("hidden");
  }

  async function turnOn() {
    setBusy(true);
    setError(null);
    try {
      await enablePush();
      setMode("hidden");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not turn on alerts.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="region" aria-label="Phone alerts" className="mx-4 mt-4 flex items-start gap-3 rounded-surface border border-rule bg-white p-4 shadow-surface sm:mx-6 md:mx-8">
      <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-academic" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-navy">Get alerts on this phone</p>
        {mode === "ask" ? (
          <>
            <p className="mt-0.5 text-sm text-slate-600">Absent marks, fee payments and school notices. Free, and you can turn them off any time.</p>
            {error && <p role="alert" className="mt-2 text-sm font-medium text-absent">{error}</p>}
            <div className="mt-3 flex gap-2">
              <button onClick={turnOn} disabled={busy} className="min-h-[44px] rounded-control bg-academic px-4 text-sm font-bold text-white hover:bg-academic-light disabled:opacity-60">
                {busy ? "Turning on…" : "Turn on alerts"}
              </button>
              <button onClick={dismiss} className="min-h-[44px] rounded-control px-4 text-sm font-semibold text-slate-600 hover:bg-neutral-100">
                Not now
              </button>
            </div>
          </>
        ) : (
          <p className="mt-0.5 text-sm text-slate-600">On iPhone, tap the Share button, choose &ldquo;Add to Home Screen&rdquo;, then open Nalanda from your home screen to turn on alerts.</p>
        )}
      </div>
      {mode === "ios" && (
        <button onClick={dismiss} aria-label="Dismiss" className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center rounded-control text-slate-500 hover:bg-neutral-100">
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
