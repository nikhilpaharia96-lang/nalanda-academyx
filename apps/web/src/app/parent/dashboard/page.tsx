"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PortalShell } from "@/components/portal-shell";
import { ChildSwitcher } from "@/components/child-switcher";
import { useChildren } from "@/lib/child-context";
import { api } from "@/lib/api-client";
import { PARENT_NAV } from "@/lib/parent-nav";
import { ChevronRight, Loader2 } from "lucide-react";

interface AttendanceHistory { summary: { percentage: number | null; total?: number; present?: number } }
interface FeeRow { status: string; amount: number; remainingAmount?: number }
interface FeesResponse { monthlyFees: FeeRow[]; extraFees: FeeRow[] }
interface Notice { id: string; title: string; important: boolean }

function formatINR(amount: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

/** Green at 75% and above, amber from 60%, red below. Matches the student portal. */
function level(pct: number | null) {
  if (pct == null) return { text: "text-slate-500", bar: "bg-neutral-300", note: "No attendance recorded yet" };
  if (pct >= 75) return { text: "text-present", bar: "bg-present", note: "On track" };
  if (pct >= 60) return { text: "text-late", bar: "bg-late", note: "Below 75%, worth a check" };
  return { text: "text-absent", bar: "bg-absent", note: "Low. Please speak to the class teacher" };
}

export default function ParentDashboardPage() {
  const { selectedChildId, children_ } = useChildren();
  const [attendance, setAttendance] = useState<AttendanceHistory | null>(null);
  const [fees, setFees] = useState<FeesResponse | null>(null);
  const [notices, setNotices] = useState<Notice[] | null>(null);

  useEffect(() => {
    if (!selectedChildId) return;
    setAttendance(null);
    setFees(null);
    api.get<AttendanceHistory>(`/attendance/student/${selectedChildId}`).then(setAttendance).catch(() => {});
    api.get<FeesResponse>(`/fees/student/${selectedChildId}`).then(setFees).catch(() => {});
  }, [selectedChildId]);

  useEffect(() => {
    api.get<Notice[]>("/notices").then((n) => setNotices(n.slice(0, 5))).catch(() => setNotices([]));
  }, []);

  const child = children_.find((c) => c.id === selectedChildId);
  const unpaid = fees ? [...fees.monthlyFees, ...fees.extraFees].filter((f) => f.status !== "PAID" && f.status !== "WAIVED") : [];
  const pendingTotal = unpaid.reduce((s, f) => s + (f.remainingAmount ?? f.amount), 0);
  const pct = attendance?.summary.percentage ?? null;
  const att = level(pct);

  return (
    <PortalShell navItems={PARENT_NAV} loginPath="/parent/login" allowedRoles={["PARENT"]} portalLabel="Parent Portal">
      <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6 md:py-8">
        <h1 className="font-display text-2xl font-extrabold text-navy sm:text-3xl">
          {child ? child.name.replace("(DEMO) ", "") : "Dashboard"}
        </h1>
        {child && <p className="mt-1 text-sm text-slate-600">Roll {child.rollNumber}</p>}

        <div className="mt-4">
          <ChildSwitcher />
        </div>

        {child && (
          <div className="mt-5 space-y-4">
            {/* Fees first: it is the thing a parent has to act on */}
            <section aria-label="Fees" className="rounded-surface border border-rule bg-white p-5 shadow-surface">
              <h2 className="text-sm font-semibold text-slate-500">Fees due</h2>
              {!fees ? (
                <p role="status" className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                </p>
              ) : unpaid.length > 0 ? (
                <>
                  <p className="mt-1 font-display text-4xl font-extrabold text-navy">{formatINR(pendingTotal)}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    {unpaid.length} {unpaid.length === 1 ? "payment" : "payments"} pending
                  </p>
                  <Link
                    href="/parent/fees"
                    className="mt-4 flex min-h-[48px] items-center justify-center gap-2 rounded-control bg-academic px-4 text-base font-bold text-white transition hover:bg-academic-light"
                  >
                    See fees and pay
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-1 font-display text-3xl font-extrabold text-present">All paid</p>
                  <p className="mt-1 text-sm text-slate-600">No fees are pending.</p>
                  <Link href="/parent/fees" className="mt-3 inline-block text-sm font-semibold text-academic hover:underline">
                    View receipts
                  </Link>
                </>
              )}
            </section>

            <section aria-label="Attendance" className="rounded-surface border border-rule bg-white p-5 shadow-surface">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-500">Attendance</h2>
                  <p className={`mt-1 font-display text-4xl font-extrabold ${att.text}`}>{pct != null ? `${pct}%` : "—"}</p>
                </div>
                <Link href="/parent/attendance" className="flex items-center gap-0.5 pb-1 text-sm font-semibold text-academic hover:underline">
                  Daily record <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-200" aria-hidden="true">
                <div className={`h-full rounded-full ${att.bar}`} style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }} />
              </div>
              <p className="mt-2 text-sm text-slate-600">{att.note}</p>
            </section>

            <section aria-label="Notices" className="overflow-hidden rounded-surface border border-rule bg-white shadow-surface">
              <div className="flex items-center justify-between border-b border-rule px-5 py-3">
                <h2 className="font-display text-lg font-extrabold text-navy">Latest notices</h2>
                <Link href="/parent/notices" className="text-sm font-semibold text-academic hover:underline">
                  All notices
                </Link>
              </div>
              {!notices && (
                <p role="status" className="flex items-center gap-2 px-5 py-4 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                </p>
              )}
              {notices && notices.length === 0 && <p className="px-5 py-5 text-sm text-slate-500">No notices from the school yet.</p>}
              <ul className="divide-y divide-rule">
                {notices?.map((n) => (
                  <li key={n.id}>
                    <Link href="/parent/notices" className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-portal-soft/50">
                      <span className="text-base text-navy">{n.title}</span>
                      {n.important && <span className="shrink-0 rounded-full bg-gold/15 px-2 py-0.5 text-xs font-semibold text-gold-dark">Important</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </PortalShell>
  );
}
