"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, Mail } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";

const input = "mt-1 min-h-[48px] w-full rounded-control border border-rule bg-white px-3 text-base text-navy outline-none focus:border-academic";
const btn = "flex min-h-[48px] items-center justify-center gap-2 rounded-control bg-navy px-5 text-base font-bold text-white hover:bg-navy/90 disabled:opacity-50";

/** Sign-in email and password for the account that is logged in. Used on the admin Settings page. */
export function AccountSecurity() {
  const { user, logout } = useAuth();
  const canChangeEmail = ["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"].includes(user?.role ?? "");

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-extrabold text-navy">Your sign-in details</h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Signed in as <b className="text-navy">{user?.email}</b>
        </p>
      </div>
      {canChangeEmail && <EmailCard onDone={() => setTimeout(() => logout().then(() => (window.location.href = "/admin/login")), 2500)} />}
      <PasswordCard />
    </div>
  );
}

function EmailCard({ onDone }: { onDone: () => void }) {
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.post<{ email: string }>("/auth/change-email", { newEmail, currentPassword: password });
      setMsg({ ok: true, text: `Email changed to ${r.email}. Signing you out so you can sign in again with the new email…` });
      setPassword("");
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Could not change the email. Please try again." });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-surface border border-rule bg-white p-5 shadow-surface">
      <h3 className="flex items-center gap-2 font-display text-lg font-extrabold text-navy">
        <Mail className="h-5 w-5 text-academic" /> Change email
      </h3>
      <p className="mt-1 text-sm text-slate-600">This is the email you use to sign in. You will be signed out after the change.</p>
      <label className="mt-4 block text-sm font-semibold text-neutral-700">
        New email
        <input type="email" required autoComplete="email" className={input} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="name@example.com" />
      </label>
      <label className="mt-3 block text-sm font-semibold text-neutral-700">
        Current password
        <input type="password" required autoComplete="current-password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-3 flex items-start gap-2 rounded-control px-4 py-3 text-sm font-medium ${msg.ok ? "bg-present-soft text-present" : "bg-absent-soft text-absent"}`}>
          {msg.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
          {msg.text}
        </p>
      )}
      <button disabled={busy || !newEmail.includes("@") || !password} className={`${btn} mt-4 w-full sm:w-auto`}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Change email
      </button>
    </form>
  );
}

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (next !== confirm) return setMsg({ ok: false, text: "The new passwords do not match." });
    setBusy(true);
    try {
      await api.post("/auth/change-password", { currentPassword: current, newPassword: next });
      setMsg({ ok: true, text: "Password changed. Use the new password the next time you sign in." });
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Could not change the password. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-surface border border-rule bg-white p-5 shadow-surface">
      <h3 className="flex items-center gap-2 font-display text-lg font-extrabold text-navy">
        <KeyRound className="h-5 w-5 text-academic" /> Change password
      </h3>
      <label className="mt-4 block text-sm font-semibold text-neutral-700">
        Current password
        <input type="password" required autoComplete="current-password" className={input} value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="mt-3 block text-sm font-semibold text-neutral-700">
        New password (at least 8 characters)
        <input type="password" required minLength={8} autoComplete="new-password" className={input} value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="mt-3 block text-sm font-semibold text-neutral-700">
        Confirm new password
        <input type="password" required minLength={8} autoComplete="new-password" className={input} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-3 flex items-start gap-2 rounded-control px-4 py-3 text-sm font-medium ${msg.ok ? "bg-present-soft text-present" : "bg-absent-soft text-absent"}`}>
          {msg.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
          {msg.text}
        </p>
      )}
      <button disabled={busy || !current || next.length < 8 || !confirm} className={`${btn} mt-4 w-full sm:w-auto`}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Change password
      </button>
    </form>
  );
}
