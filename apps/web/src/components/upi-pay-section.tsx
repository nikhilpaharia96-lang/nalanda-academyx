"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Smartphone } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { formatCurrency, humanize } from "@/lib/fees";

interface Fee { id: string; remainingAmount: number; status: string; title?: string; feeType?: string | null; month?: number | null; year?: number }
interface Claim { id: string; studentId: string; utr: string; amount: number; status: string; note: string | null; createdAt: string }
type MatchResult = { matched: boolean; message?: string };

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  PENDING: { text: "Waiting for bank confirmation", cls: "bg-late-soft text-late" },
  APPROVED: { text: "Approved, fee paid", cls: "bg-present-soft text-present" },
  REJECTED: { text: "Rejected", cls: "bg-absent-soft text-absent" },
  NEEDS_REVIEW: { text: "Under review by the office", cls: "bg-portal-soft text-academic" },
};

function feeTitle(f: Fee) {
  if (f.title) return f.title;
  const m = f.month ? ` — ${new Date(2000, f.month - 1, 1).toLocaleString("en-IN", { month: "long" })} ${f.year}` : "";
  return `${humanize(f.feeType ?? "Fee")}${m}`;
}

/** "I paid by UPI" — the family enters the UTR + amount; the office's bank-statement entry approves it automatically. */
export function UpiPaySection({ monthlyFees, extraFees, studentId, onDone }: { monthlyFees: Fee[]; extraFees: Fee[]; studentId?: string; onDone: () => void }) {
  const options = useMemo(
    () => [
      ...monthlyFees.filter((f) => f.status !== "PAID" && f.status !== "WAIVED").map((f) => ({ key: `m:${f.id}`, label: feeTitle(f), remaining: f.remainingAmount })),
      ...extraFees.filter((f) => f.status !== "PAID" && f.status !== "WAIVED").map((f) => ({ key: `e:${f.id}`, label: feeTitle(f), remaining: f.remainingAmount })),
    ],
    [monthlyFees, extraFees],
  );
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [sel, setSel] = useState("");
  const [amount, setAmount] = useState("");
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadClaims = useCallback(() => {
    api.get<Claim[]>("/upi/claims/mine").then((all) => setClaims(studentId ? all.filter((c) => c.studentId === studentId) : all)).catch(() => setClaims([]));
  }, [studentId]);
  useEffect(loadClaims, [loadClaims]);

  useEffect(() => {
    if (!options.find((o) => o.key === sel)) {
      setSel(options[0]?.key ?? "");
      setAmount(options[0] ? String(options[0].remaining) : "");
    }
  }, [options, sel]);

  if (options.length === 0 && (claims?.length ?? 0) === 0) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const [kind, id] = sel.split(":");
      const r = await api.post<{ match: MatchResult }>("/upi/claims", {
        studentFeeId: kind === "m" ? id : undefined,
        extraFeeId: kind === "e" ? id : undefined,
        utr: utr.trim(),
        amount: Number(amount),
      });
      setUtr("");
      setMsg({ ok: true, text: r.match.matched ? "Payment verified and your fee is marked paid." : "UTR submitted. It will be approved automatically once the school sees the payment in its bank account." });
      loadClaims();
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Could not submit. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  const hasOpenClaim = (claims ?? []).some((c) => c.status === "PENDING" || c.status === "NEEDS_REVIEW");
  const input = "mt-1 min-h-[48px] w-full rounded-control border border-rule bg-white px-3 text-base text-navy outline-none focus:border-academic";

  return (
    <section aria-labelledby="upi-heading">
      <details className="group rounded-surface border border-rule bg-white shadow-surface" open={hasOpenClaim || undefined}>
        <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
          <Smartphone className="h-5 w-5 shrink-0 text-academic" />
          <span className="flex-1">
            <span id="upi-heading" className="block font-display text-lg font-extrabold text-navy">Paid with a UPI app?</span>
            <span className="block text-sm text-slate-600">Enter your UTR so the school can match your payment.</span>
          </span>
          <span className="text-sm font-semibold text-academic group-open:hidden">Open</span>
        </summary>
        <div className="border-t border-rule p-5">
          {options.length > 0 && (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-neutral-700 sm:col-span-2">
                Which fee did you pay?
                <select className={input} value={sel} onChange={(e) => { setSel(e.target.value); setAmount(String(options.find((o) => o.key === e.target.value)?.remaining ?? "")); }}>
                  {options.map((o) => <option key={o.key} value={o.key}>{o.label} (due {formatCurrency(o.remaining)})</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-neutral-700">
                Amount paid (₹)
                <input type="number" inputMode="decimal" min="1" step="0.01" required className={input} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-neutral-700">
                UTR or transaction ID
                <input required inputMode="numeric" autoComplete="off" className={`${input} font-mono`} placeholder="12-digit number from your UPI app" value={utr} onChange={(e) => setUtr(e.target.value)} />
              </label>
              <div className="sm:col-span-2">
                <button disabled={busy || !utr.trim() || !(Number(amount) > 0)} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-control bg-navy px-5 text-base font-bold text-white disabled:opacity-50 sm:w-auto">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />} Submit UTR
                </button>
                <p className="mt-2 text-sm text-slate-600">Pay the school first, then enter the UTR shown in your UPI app. It is approved automatically when the UTR and amount match the school&rsquo;s bank record.</p>
              </div>
            </form>
          )}
          {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-4 rounded-control px-4 py-3 text-sm font-medium ${msg.ok ? "bg-present-soft text-present" : "bg-absent-soft text-absent"}`}>{msg.text}</p>}
          {claims && claims.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-1 text-sm font-semibold text-slate-500">Your UTR submissions</h3>
              <ul className="divide-y divide-rule text-sm">
                {claims.slice(0, 8).map((c) => {
                  const s = STATUS_LABEL[c.status] ?? { text: c.status, cls: "bg-neutral-100 text-neutral-700" };
                  return (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                      <span><span className="font-mono">{c.utr}</span> · {formatCurrency(c.amount)}{c.note && c.status !== "APPROVED" ? <span className="block text-sm text-neutral-500">{c.note}</span> : null}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
