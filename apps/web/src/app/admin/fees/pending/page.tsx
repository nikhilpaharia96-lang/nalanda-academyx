"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { StatusBadge } from "@/components/fees/StatusBadge";
import { api } from "@/lib/api-client";
import { FEE_TYPES, formatCurrency, formatDate, humanize } from "@/lib/fees";
import { Loader2, AlertCircle, BellRing } from "lucide-react";

interface Ref {
  id: string;
  name: string;
}
interface PendingRow {
  studentFeeId: string;
  student: { id: string; name: string; studentId: string; admissionNumber: string };
  class: { id: string; name: string };
  section: { id: string; name: string };
  feeType: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string;
  status: string;
}

export default function PendingFeesPage() {
  const [classes, setClasses] = useState<Ref[]>([]);
  const [sections, setSections] = useState<Ref[]>([]);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [feeType, setFeeType] = useState("");
  const [dueDateFrom, setDueDateFrom] = useState("");
  const [dueDateTo, setDueDateTo] = useState("");

  const [rows, setRows] = useState<PendingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<Ref[]>("/classes").then(setClasses).catch(() => {});
  }, []);
  useEffect(() => {
    if (!classId) {
      setSections([]);
      setSectionId("");
      return;
    }
    api.get<Ref[]>(`/sections?classId=${classId}`).then(setSections).catch(() => {});
  }, [classId]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (classId) params.set("classId", classId);
    if (sectionId) params.set("sectionId", sectionId);
    if (feeType) params.set("feeType", feeType);
    if (dueDateFrom) params.set("dueDateFrom", dueDateFrom);
    if (dueDateTo) params.set("dueDateTo", dueDateTo);
    api
      .get<PendingRow[]>(`/fees/pending?${params.toString()}`)
      .then(setRows)
      .catch((e) => setError(e.message || "Failed to load pending fees"))
      .finally(() => setLoading(false));
  }, [classId, sectionId, feeType, dueDateFrom, dueDateTo]);

  const totalDue = rows.reduce((s, r) => s + r.remainingAmount, 0);
  const studentIds = Array.from(new Set(rows.map((r) => r.student.id)));
  const [reminding, setReminding] = useState(false);
  const [reminderMsg, setReminderMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function sendReminders() {
    if (!window.confirm(`Send a fee reminder to the families of ${studentIds.length} student${studentIds.length === 1 ? "" : "s"}?`)) return;
    setReminding(true);
    setReminderMsg(null);
    try {
      const r = await api.post<{ sent: number; skipped: number; nothingDue: number }>("/fees/reminders", { studentIds });
      const parts = [`Reminder sent to ${r.sent} ${r.sent === 1 ? "family" : "families"}.`];
      if (r.skipped) parts.push(`${r.skipped} skipped because they were reminded in the last 20 hours.`);
      setReminderMsg({ ok: true, text: parts.join(" ") + " Families who have not turned on alerts will still see the fee in their portal." });
    } catch (e) {
      setReminderMsg({ ok: false, text: e instanceof Error ? e.message : "Could not send reminders. Please try again." });
    } finally {
      setReminding(false);
    }
  }

  return (
    <AdminShell>
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Pending Fees</h1>
      </div>

      <div className="p-4 sm:p-8">
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <select value={classId} onChange={(e) => setClassId(e.target.value)} className="rounded-control border border-neutral-300 bg-white px-3 py-2 text-sm">
            <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!classId} className="rounded-control border border-neutral-300 bg-white px-3 py-2 text-sm disabled:bg-neutral-100">
            <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select value={feeType} onChange={(e) => setFeeType(e.target.value)} className="rounded-control border border-neutral-300 bg-white px-3 py-2 text-sm">
            <option value="">All fee types</option>
            {FEE_TYPES.map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </select>
          <input type="date" value={dueDateFrom} onChange={(e) => setDueDateFrom(e.target.value)} className="rounded-control border border-neutral-300 px-3 py-2 text-sm" placeholder="Due from" />
          <input type="date" value={dueDateTo} onChange={(e) => setDueDateTo(e.target.value)} className="rounded-control border border-neutral-300 px-3 py-2 text-sm" placeholder="Due to" />
        </div>

        {!loading && !error && rows.length > 0 && (
          <div className="mb-4 rounded-control border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <strong>{rows.length}</strong> unpaid fee record{rows.length === 1 ? "" : "s"} totalling <strong>{formatCurrency(totalDue)}</strong> remaining.
          </div>
        )}

        {!loading && !error && rows.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <button onClick={sendReminders} disabled={reminding} className="flex min-h-[44px] items-center gap-2 rounded-control bg-navy px-4 text-sm font-bold text-white hover:bg-navy/90 disabled:opacity-60">
              {reminding ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
              Send reminder to {studentIds.length} {studentIds.length === 1 ? "family" : "families"}
            </button>
            <span className="text-sm text-slate-600">Uses the filters above, so you can remind one class at a time.</span>
          </div>
        )}
        {reminderMsg && (
          <p role={reminderMsg.ok ? "status" : "alert"} className={`mb-4 rounded-control px-4 py-3 text-sm font-medium ${reminderMsg.ok ? "bg-present-soft text-present" : "bg-absent-soft text-absent"}`}>
            {reminderMsg.text}
          </p>
        )}

        {!loading && !error && rows.length > 0 && (
          <ul className="space-y-3 md:hidden">
            {rows.map((r) => (
              <li key={r.studentFeeId} className="rounded-surface border border-rule bg-white p-4 shadow-surface">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-navy">{r.student.name}</p>
                    <p className="text-xs text-slate-600">{r.class.name} · {r.section.name} · {humanize(r.feeType)}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="mt-3 flex items-end justify-between">
                  <p className="text-lg font-bold text-slate-900">
                    {formatCurrency(r.remainingAmount)}
                    {r.paidAmount > 0 && <span className="ml-1 text-xs font-normal text-slate-500">of {formatCurrency(r.amount)}</span>}
                  </p>
                  <p className="text-xs text-slate-600">Due {formatDate(r.dueDate)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className={`overflow-x-auto rounded-control border border-rule bg-white shadow-sm ${!loading && !error && rows.length > 0 ? "hidden md:block" : ""}`}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-rule bg-neutral-50 text-xs text-neutral-500">
              <tr>
                <th className="px-5 py-3 font-medium">Student</th>
                <th className="px-5 py-3 font-medium">Class</th>
                <th className="px-5 py-3 font-medium">Section</th>
                <th className="px-5 py-3 font-medium">Fee</th>
                <th className="px-5 py-3 font-medium">Amount Due</th>
                <th className="px-5 py-3 font-medium">Due Date</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-neutral-500">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && error && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-red-600">
                    {error}
                  </td>
                </tr>
              )}
              {!loading && !error && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-16 text-center text-neutral-500">
                    <AlertCircle className="mx-auto mb-2 h-6 w-6 text-neutral-300" />
                    No pending fees for these filters — everyone&apos;s paid up.
                  </td>
                </tr>
              )}
              {!loading &&
                !error &&
                rows.map((r) => (
                  <tr key={r.studentFeeId} className="hover:bg-neutral-50">
                    <td className="px-5 py-3 font-medium text-navy">{r.student.name}</td>
                    <td className="px-5 py-3">{r.class.name}</td>
                    <td className="px-5 py-3">{r.section.name}</td>
                    <td className="px-5 py-3">{humanize(r.feeType)}</td>
                    <td className="px-5 py-3 font-medium">
                      {formatCurrency(r.remainingAmount)}
                      {r.paidAmount > 0 && <span className="ml-1 text-xs font-normal text-neutral-400">of {formatCurrency(r.amount)}</span>}
                    </td>
                    <td className="px-5 py-3 text-neutral-500">{formatDate(r.dueDate)}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
