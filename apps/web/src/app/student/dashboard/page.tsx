"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StudentShell } from "@/components/student-shell";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api-client";
import { payFee } from "@/lib/razorpay";
import { STUDENT_NAV } from "@/lib/student-nav";
import Image from "next/image";
import { Loader2 } from "lucide-react";
import { EmptyArt } from "@/components/empty-art";

interface StudentProfile {
  id: string;
  name: string;
  studentId: string;
  classId: string;
  sectionId: string;
  rollNumber: string;
}
interface AttendanceHistory {
  summary: { percentage: number | null; total: number; present: number };
}
interface FeeRow {
  id: string;
  amount: number;
  remainingAmount: number;
  dueDate: string;
  status: string;
}
interface FeesResponse {
  monthlyFees: FeeRow[];
  extraFees: FeeRow[];
}
interface Notice {
  id: string;
  title: string;
  important: boolean;
  publishedAt: string;
}

function formatINR(amount: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

function formatLongDate(d: Date) {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [attendance, setAttendance] = useState<AttendanceHistory | null>(null);
  const [fees, setFees] = useState<FeesResponse | null>(null);
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadFees = useCallback(() => {
    if (!user?.profileId) return;
    api.get<FeesResponse>(`/fees/student/${user.profileId}`).then(setFees);
  }, [user?.profileId]);

  useEffect(() => {
    if (!user?.profileId) return;
    api.get<StudentProfile>(`/students/${user.profileId}`).then(setProfile);
    api.get<AttendanceHistory>(`/attendance/student/${user.profileId}`).then(setAttendance);
    api.get<Notice[]>("/notices").then((n) => setNotices(n.slice(0, 5)));
    loadFees();
  }, [user?.profileId, loadFees]);

  const pendingMonthly = fees?.monthlyFees.filter((f) => f.status !== "PAID" && f.status !== "WAIVED") ?? [];
  const pendingExtra = fees?.extraFees.filter((f) => f.status !== "PAID" && f.status !== "WAIVED") ?? [];
  const allPending = [...pendingMonthly.map((f) => ({ kind: "monthly" as const, fee: f })), ...pendingExtra.map((f) => ({ kind: "extra" as const, fee: f }))].sort(
    (a, b) => new Date(a.fee.dueDate).getTime() - new Date(b.fee.dueDate).getTime(),
  );
  const pendingTotal = allPending.reduce((s, p) => s + p.fee.remainingAmount, 0);
  const next = allPending[0];

  async function handlePay() {
    if (!next) return;
    setPaying(true);
    setMessage(null);
    await payFee({
      studentFeeId: next.kind === "monthly" ? next.fee.id : undefined,
      extraFeeId: next.kind === "extra" ? next.fee.id : undefined,
      amount: next.fee.remainingAmount,
      studentName: profile?.name ?? user?.email ?? "Student",
      studentEmail: user?.email,
      onSuccess: () => {
        setMessage({ type: "success", text: "Payment successful! Your receipt is available in Fees." });
        setPaying(false);
        loadFees();
      },
      onError: (msg) => {
        setMessage({ type: "error", text: msg });
        setPaying(false);
      },
    });
  }

  const pct = attendance?.summary.percentage ?? null;
  const today = new Date();

  return (
    <StudentShell navItems={STUDENT_NAV} loginPath="/student/login" allowedRoles={["STUDENT"]} portalLabel="Student Portal">
      <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        <header className="relative overflow-hidden rounded-surface border border-rule bg-[#F3F7FA] shadow-surface">
          <div className="relative z-10 px-5 pb-2 pt-6 sm:px-8 sm:py-10">
            <h2 className="font-display text-2xl font-extrabold text-navy sm:text-3xl">
              Hello, {profile ? profile.name.replace("(DEMO) ", "").trim().split(" ")[0] : "there"}
            </h2>
            <p className="mt-1 text-sm text-slate-700 sm:max-w-[50%]">
              {today.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
              {profile ? ` · Roll ${profile.rollNumber}` : ""}
            </p>
          </div>
          <Image
            src="/images/student/dashboard-banner.webp"
            alt=""
            width={2000}
            height={625}
            priority
            className="h-28 w-full object-cover object-right sm:absolute sm:inset-y-0 sm:right-0 sm:h-full sm:w-auto sm:max-w-none"
          />
        </header>

        {message && (
          <div className={`rounded-2xl px-4 py-3 text-sm ${message.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`} role="status">
            {message.text}
          </div>
        )}

        {/* Attendance */}
        <section className="rounded-surface border border-rule bg-white p-5 shadow-surface">
          <h3 className="font-display text-lg font-extrabold text-navy">Attendance</h3>
          <div className="mt-4 flex items-center gap-5">
            <AttendanceRing percentage={pct} />
            <dl className="flex-1 space-y-3 text-base">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-neutral-300" /> School days:
                </dt>
                <dd className="font-bold text-slate-900">{attendance ? attendance.summary.total : "—"}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" /> Present:
                </dt>
                <dd className="font-bold text-slate-900">{attendance ? attendance.summary.present : "—"}</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Fees */}
        <section className="rounded-surface border border-rule bg-white p-5 shadow-surface">
          <h3 className="font-display text-lg font-extrabold text-navy">Fees &amp; Payments</h3>
          {!fees ? (
            <div className="mt-4 flex items-center gap-2 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : next ? (
            <>
              <p className="mt-3 font-display text-4xl font-extrabold text-slate-900">{formatINR(pendingTotal)}</p>
              <p className="mt-1 text-slate-500">
                due on {formatLongDate(new Date(next.fee.dueDate))}
                {allPending.length > 1 && ` · ${allPending.length} pending`}
              </p>
              <button
                onClick={handlePay}
                disabled={paying}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-control bg-academic px-4 py-3 text-base font-bold text-white transition hover:bg-academic-light disabled:opacity-60"
              >
                {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Pay now
              </button>
              <Link href="/student/fees" className="mt-3 block text-center text-sm font-medium text-portal hover:underline">
                View all fees &amp; receipts
              </Link>
            </>
          ) : (
            <>
              <EmptyArt art="fees" compact title="All caught up" text="No pending fees right now." />
              <Link href="/student/fees" className="block text-center text-sm font-medium text-portal hover:underline">
                View payment history
              </Link>
            </>
          )}
        </section>

        {/* Latest notices */}
        <section className="rounded-surface border border-rule bg-white p-5 shadow-surface">
          <h3 className="font-display text-lg font-extrabold text-navy">Latest Notices</h3>
          {!notices && (
            <div className="mt-4 flex items-center gap-2 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          )}
          {notices && notices.length === 0 && <EmptyArt art="notices" compact title="No notices yet" text="Announcements from the school will show up here." />}
          <ul className="mt-2 divide-y divide-slate-200">
            {notices?.map((n) => (
              <li key={n.id}>
                <Link href="/student/notices" className="flex items-center justify-between gap-3 py-3.5">
                  <span className="text-base text-slate-900">
                    {n.title}
                    {n.important && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-medium text-amber-700">Important</span>}
                  </span>
                  <DateChip iso={n.publishedAt} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </StudentShell>
  );
}

function AttendanceRing({ percentage }: { percentage: number | null }) {
  const size = 116;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const value = Math.max(0, Math.min(100, percentage ?? 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E4E8EE" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={value >= 75 ? "#0F8A5F" : value >= 60 ? "#B7791F" : "#C8372D"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (value / 100) * c}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-3xl font-extrabold text-slate-900">
        {percentage != null ? `${percentage}%` : "—"}
      </span>
    </div>
  );
}

function DateChip({ iso }: { iso: string }) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const recent = Date.now() - d.getTime() < 4 * 24 * 60 * 60 * 1000;
  return (
    <span
      className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-center leading-tight ${
        recent ? "bg-portal text-white" : "bg-portal-soft text-slate-800"
      }`}
    >
      <span className="text-base font-bold">{d.getDate()}</span>
      <span className="text-xs">{d.toLocaleDateString("en-US", { month: "short" })}</span>
    </span>
  );
}
