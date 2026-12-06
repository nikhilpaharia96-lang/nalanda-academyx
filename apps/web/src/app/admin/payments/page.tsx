"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin-shell";
import { StatusBadge } from "@/components/fees/StatusBadge";
import { api } from "@/lib/api-client";
import { FEE_TYPES, OFFLINE_METHODS, formatCurrency, formatDate, humanize } from "@/lib/fees";
import { Loader2, Search, CreditCard, Wallet, Download, X } from "lucide-react";

interface Ref {
  id: string;
  name: string;
}
interface PaymentRow {
  id: string;
  student: { id: string; name: string; studentId: string; admissionNumber: string } | null;
  class: { id: string; name: string } | null;
  section: { id: string; name: string } | null;
  feeType: string | null;
  amount: number;
  method: string;
  status: string;
  receiptNumber: string | null;
  createdAt: string;
}

function exportCsv(rows: PaymentRow[]) {
  const esc = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["Date", "Student", "Admission no.", "Class", "Section", "Fee", "Amount", "Method", "Status", "Receipt"].join(",")];
  for (const r of rows) {
    lines.push([r.createdAt.slice(0, 10), r.student?.name, r.student?.admissionNumber, r.class?.name, r.section?.name, humanize(r.feeType), r.amount, humanize(r.method), humanize(r.status), r.receiptNumber].map(esc).join(","));
  }
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `payments-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const sel = "min-h-[44px] rounded-control border border-rule bg-white px-3 text-sm text-navy outline-none focus:border-academic disabled:bg-neutral-100";

export default function AdminPaymentsPage() {
  const [classes, setClasses] = useState<Ref[]>([]);
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [sections, setSections] = useState<Ref[]>([]);
  const [feeType, setFeeType] = useState("");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showFilters, setShowFilters] = useState(false); // phones only; always visible on larger screens

  const anyFilter = Boolean(search || classId || sectionId || feeType || status || method || dateFrom || dateTo);
  function clearFilters() {
    setSearch(""); setClassId(""); setSectionId(""); setFeeType(""); setStatus(""); setMethod(""); setDateFrom(""); setDateTo("");
  }
  function setRange(days: number | "month") {
    const to = new Date();
    const from = days === "month" ? new Date(to.getFullYear(), to.getMonth(), 1) : new Date(to.getTime() - (days - 1) * 86400000);
    const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    setDateFrom(iso(from));
    setDateTo(iso(to));
  }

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
    if (search) params.set("search", search);
    if (classId) params.set("classId", classId);
    if (sectionId) params.set("sectionId", sectionId);
    if (feeType) params.set("feeType", feeType);
    if (status) params.set("status", status);
    if (method) params.set("method", method);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    const timeout = setTimeout(() => {
      api
        .get<PaymentRow[]>(`/payments?${params.toString()}`)
        .then(setRows)
        .catch((e) => setError(e.message || "Failed to load payments"))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timeout);
  }, [search, classId, sectionId, feeType, status, method, dateFrom, dateTo]);

  const paid = rows.filter((r) => r.status === "PAID");
  const paidTotal = paid.reduce((s, r) => s + r.amount, 0);
  const onlineTotal = paid.filter((r) => r.method === "RAZORPAY").reduce((s, r) => s + r.amount, 0);
  const openCount = rows.filter((r) => r.status === "PENDING" || r.status === "PROCESSING").length;

  return (
    <AdminShell>
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-extrabold text-navy">Payments</h1>
          <div className="flex gap-2">
            <button
              onClick={() => exportCsv(rows)}
              disabled={rows.length === 0}
              className="flex min-h-[44px] items-center gap-1.5 rounded-control border border-rule bg-white px-4 text-sm font-semibold text-navy hover:bg-neutral-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <Link href="/admin/payments/receive" className="flex min-h-[44px] items-center gap-1.5 rounded-control bg-navy px-4 text-sm font-semibold text-white hover:bg-navy/90">
              <Wallet className="h-4 w-4" /> Receive payment
            </Link>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-8">
        {/* Totals follow the filters below, so "collected this month" is one tap away */}
        <dl className="grid grid-cols-3 gap-3">
          <div className="rounded-surface border border-rule bg-white p-4 shadow-surface">
            <dt className="text-sm font-semibold text-slate-500">Collected</dt>
            <dd className="mt-1 font-display text-xl font-extrabold text-present sm:text-3xl">{formatCurrency(paidTotal)}</dd>
            <dd className="text-xs text-slate-500">{paid.length} paid</dd>
          </div>
          <div className="rounded-surface border border-rule bg-white p-4 shadow-surface">
            <dt className="text-sm font-semibold text-slate-500">Online</dt>
            <dd className="mt-1 font-display text-xl font-extrabold text-navy sm:text-3xl">{formatCurrency(onlineTotal)}</dd>
            <dd className="text-xs text-slate-500">Offline {formatCurrency(paidTotal - onlineTotal)}</dd>
          </div>
          <div className="rounded-surface border border-rule bg-white p-4 shadow-surface">
            <dt className="text-sm font-semibold text-slate-500">In progress</dt>
            <dd className={`mt-1 font-display text-xl font-extrabold sm:text-3xl ${openCount > 0 ? "text-late" : "text-navy"}`}>{openCount}</dd>
            <dd className="text-xs text-slate-500">pending or processing</dd>
          </div>
        </dl>

        <div className="space-y-3 rounded-surface border border-rule bg-white p-4 shadow-surface">
          <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name"
              aria-label="Search by student name"
              className="min-h-[44px] w-full rounded-control border border-rule bg-white pl-9 pr-3 text-sm outline-none focus:border-academic"
            />
          </div>
          <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className="min-h-[44px] rounded-control border border-rule px-4 text-sm font-semibold text-navy md:hidden">
            Filters{anyFilter ? " •" : ""}
          </button>
          </div>
          <div className={`${showFilters ? "block" : "hidden"} space-y-3 md:block`}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <select aria-label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} className={sel}>
              <option value="">All classes</option>
              {classes.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
            <select aria-label="Section" value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!classId} className={sel}>
              <option value="">All sections</option>
              {sections.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
            </select>
            <select aria-label="Fee type" value={feeType} onChange={(e) => setFeeType(e.target.value)} className={sel}>
              <option value="">All fee types</option>
              {FEE_TYPES.map((t) => (<option key={t} value={t}>{humanize(t)}</option>))}
            </select>
            <select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)} className={sel}>
              <option value="">All methods</option>
              <option value="RAZORPAY">Online (Razorpay)</option>
              {OFFLINE_METHODS.map((m) => (<option key={m.value} value={m.value}>{m.label}</option>))}
            </select>
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={sel}>
              <option value="">All statuses</option>
              {["PAID", "PENDING", "PROCESSING", "FAILED", "CANCELLED"].map((s) => (<option key={s} value={s}>{humanize(s)}</option>))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <label className="flex items-center gap-2">
              From <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={sel} />
            </label>
            <label className="flex items-center gap-2">
              To <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={sel} />
            </label>
            <button onClick={() => setRange(1)} className="min-h-[44px] rounded-control border border-rule px-3 font-semibold text-navy hover:bg-neutral-50">Today</button>
            <button onClick={() => setRange(7)} className="min-h-[44px] rounded-control border border-rule px-3 font-semibold text-navy hover:bg-neutral-50">Last 7 days</button>
            <button onClick={() => setRange("month")} className="min-h-[44px] rounded-control border border-rule px-3 font-semibold text-navy hover:bg-neutral-50">This month</button>
            {anyFilter && (
              <button onClick={clearFilters} className="flex min-h-[44px] items-center gap-1 rounded-control px-3 font-semibold text-absent hover:bg-absent-soft">
                <X className="h-4 w-4" /> Clear filters
              </button>
            )}
          </div>
          </div>
        </div>

        {/* Phones: one card per payment */}
        <div className="md:hidden">
          {loading && <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading payments…</p>}
          {!loading && error && <p role="alert" className="rounded-control bg-absent-soft px-4 py-3 text-sm text-absent">{error}</p>}
          {!loading && !error && rows.length === 0 && <p className="py-10 text-center text-sm text-neutral-500">No payments found for these filters.</p>}
          <ul className="space-y-3">
            {!loading && !error && rows.map((r) => (
              <li key={r.id} className="rounded-surface border border-rule bg-white p-4 shadow-surface">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-navy">{r.student?.name ?? "Unknown student"}</p>
                    <p className="text-sm text-slate-500">{[r.class?.name, r.section?.name].filter(Boolean).join(" ")} · {humanize(r.feeType)}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <div>
                    <p className="font-display text-xl font-extrabold text-navy">{formatCurrency(r.amount)}</p>
                    <p className="text-sm text-slate-500">{formatDate(r.createdAt)} · {r.method === "RAZORPAY" ? "Online" : humanize(r.method)}</p>
                  </div>
                  {r.receiptNumber && (
                    <Link href={`/admin/payments/receipts?paymentId=${r.id}`} className="flex min-h-[44px] items-center rounded-control border border-rule px-3 text-sm font-semibold text-academic">
                      Receipt {r.receiptNumber}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="hidden overflow-x-auto rounded-surface border border-rule bg-white shadow-surface md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-rule bg-neutral-50 text-xs text-neutral-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Student</th>
                <th className="px-5 py-3 font-semibold">Class</th>
                <th className="px-5 py-3 font-semibold">Section</th>
                <th className="px-5 py-3 font-semibold">Fee</th>
                <th className="px-5 py-3 font-semibold">Amount</th>
                <th className="px-5 py-3 font-semibold">Method</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading && (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-neutral-500">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                    Loading payments…
                  </td>
                </tr>
              )}
              {!loading && error && (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-red-600">
                    {error}
                  </td>
                </tr>
              )}
              {!loading && !error && rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-16 text-center text-neutral-500">
                    <CreditCard className="mx-auto mb-2 h-6 w-6 text-neutral-300" />
                    No payments found for these filters.
                  </td>
                </tr>
              )}
              {!loading &&
                !error &&
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-neutral-50">
                    <td className="px-5 py-3 font-medium text-navy">{r.student?.name ?? "—"}</td>
                    <td className="px-5 py-3">{r.class?.name ?? "—"}</td>
                    <td className="px-5 py-3">{r.section?.name ?? "—"}</td>
                    <td className="px-5 py-3">{humanize(r.feeType)}</td>
                    <td className="px-5 py-3 font-medium">{formatCurrency(r.amount)}</td>
                    <td className="px-5 py-3">{humanize(r.method)}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-3 text-neutral-500">{formatDate(r.createdAt)}</td>
                    <td className="px-5 py-3">
                      {r.receiptNumber ? (
                        <Link href={`/admin/payments/receipts?paymentId=${r.id}`} className="font-mono text-xs text-academic hover:underline">
                          {r.receiptNumber}
                        </Link>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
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
