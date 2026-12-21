"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Loader2, Receipt as ReceiptIcon, X } from "lucide-react";
import { api, downloadFile } from "@/lib/api-client";
import { payFee } from "@/lib/razorpay";
import { formatCurrency, formatDate, humanize, monthName, statusBadgeClass } from "@/lib/fees";
import { UpiPaySection } from "@/components/upi-pay-section";

interface StudentFee {
  id: string;
  month: number | null;
  year: number;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string;
  status: string;
  feeType: string | null;
}
interface ExtraFee {
  id: string;
  title: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string;
  status: string;
}
interface FeesResponse {
  monthlyFees: StudentFee[];
  extraFees: ExtraFee[];
}
interface Payment {
  id: string;
  studentId?: string;
  amount: number;
  status: string;
  paidAt: string | null;
  method: string | null;
  gateway: string;
  createdAt: string;
}
interface ReceiptData {
  school: { name: string; address: string | null; phone: string | null; email: string | null };
  receiptNumber: string | null;
  student: { name: string; admissionNumber: string } | null;
  class: string | null;
  section: string | null;
  feeType: string | null;
  feeMonth: number | null;
  amount: number;
  remainingAfterThisPayment: number | null;
  paymentCategory: string;
  method: string | null;
  transactionId: string | null;
  paymentDate: string | null;
  status: string;
  paymentId: string;
}

/** One fee the family can pay, whether it is a monthly fee or an extra one. */
interface DueItem {
  key: string;
  kind: "monthly" | "extra";
  id: string;
  title: string;
  dueDate: string;
  status: string;
  paidAmount: number;
  remainingAmount: number;
  overdue: boolean;
}

function monthlyTitle(f: StudentFee) {
  const m = f.month ? ` — ${monthName(f.month)} ${f.year}` : "";
  return `${humanize(f.feeType)}${m}`;
}

/**
 * Everything a family needs to settle fees: what is due, pay online, report a UPI payment,
 * and find receipts. Shared by the student and parent portals so they never drift apart.
 */
export function FeesPanel({
  studentId,
  studentName,
  studentEmail,
  onlyThisStudentsPayments,
}: {
  studentId: string | null | undefined;
  studentName: string;
  studentEmail?: string;
  /** Parents see payments for all their children from the API; this narrows them to the selected child. */
  onlyThisStudentsPayments?: boolean;
}) {
  const [fees, setFees] = useState<FeesResponse | null>(null);
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [payingKey, setPayingKey] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const load = useCallback(() => {
    if (!studentId) return;
    setLoadError(null);
    api
      .get<FeesResponse>(`/fees/student/${studentId}`)
      .then(setFees)
      .catch(() => setLoadError("Could not load fees. Check your connection and try again."));
    api
      .get<Payment[]>("/payments/mine")
      .then((all) => {
        const visible = all.filter((p) => p.status !== "FAILED");
        setPayments(onlyThisStudentsPayments ? visible.filter((p) => p.studentId === studentId) : visible);
      })
      .catch(() => setPayments([]));
  }, [studentId, onlyThisStudentsPayments]);

  useEffect(() => {
    setFees(null);
    setPayments(null);
    setMessage(null);
    load();
  }, [load]);

  const due = useMemo<DueItem[]>(() => {
    if (!fees) return [];
    const now = Date.now();
    const open = (s: string) => s !== "PAID" && s !== "WAIVED" && s !== "CANCELLED";
    const items: DueItem[] = [
      ...fees.monthlyFees.filter((f) => open(f.status)).map<DueItem>((f) => ({ key: `m:${f.id}`, kind: "monthly", id: f.id, title: monthlyTitle(f), dueDate: f.dueDate, status: f.status, paidAmount: f.paidAmount, remainingAmount: f.remainingAmount, overdue: false })),
      ...fees.extraFees.filter((f) => open(f.status)).map<DueItem>((f) => ({ key: `e:${f.id}`, kind: "extra", id: f.id, title: f.title, dueDate: f.dueDate, status: f.status, paidAmount: f.paidAmount, remainingAmount: f.remainingAmount, overdue: false })),
    ];
    for (const i of items) i.overdue = i.status === "OVERDUE" || new Date(i.dueDate).getTime() < now - 24 * 60 * 60 * 1000;
    return items.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [fees]);

  const total = due.reduce((s, i) => s + i.remainingAmount, 0);
  const overdueCount = due.filter((i) => i.overdue).length;
  const next = due[0];

  async function pay(item: DueItem) {
    setPayingKey(item.key);
    setMessage(null);
    await payFee({
      studentFeeId: item.kind === "monthly" ? item.id : undefined,
      extraFeeId: item.kind === "extra" ? item.id : undefined,
      amount: item.remainingAmount,
      studentName,
      studentEmail,
      description: item.title,
      onSuccess: () => {
        setMessage({ tone: "success", text: `Payment of ${formatCurrency(item.remainingAmount)} received for ${item.title}. Your receipt is in Payment history below.` });
        setPayingKey(null);
        load();
      },
      onError: (text) => {
        setMessage({ tone: /cancel/i.test(text) ? "info" : "error", text: /cancel/i.test(text) ? "Payment cancelled. You have not been charged." : text });
        setPayingKey(null);
      },
    });
  }

  async function viewReceipt(paymentId: string) {
    try {
      setReceipt(await api.get<ReceiptData>(`/payments/${paymentId}/receipt`));
    } catch {
      setMessage({ tone: "error", text: "Could not open the receipt. Please try again." });
    }
  }

  async function downloadReceipt(paymentId: string) {
    setDownloadingId(paymentId);
    try {
      await downloadFile(`/payments/${paymentId}/receipt/pdf`, `receipt-${paymentId}.pdf`);
    } catch {
      setMessage({ tone: "error", text: "Could not download the receipt. Please try again." });
    } finally {
      setDownloadingId(null);
    }
  }

  const toneClass = { success: "bg-present-soft text-present", error: "bg-absent-soft text-absent", info: "bg-neutral-100 text-neutral-700" } as const;

  return (
    <div className="space-y-6">
      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-control px-4 py-3 text-sm font-medium ${toneClass[message.tone]}`}>
          {message.tone === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          {message.text}
        </p>
      )}

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-absent-soft px-4 py-3 text-sm text-absent">
          {loadError}
          <button onClick={load} className="rounded-control border border-absent/30 px-3 py-1.5 font-semibold hover:bg-white">
            Try again
          </button>
        </div>
      )}

      {!fees && !loadError && (
        <p role="status" className="flex items-center gap-2 text-sm text-neutral-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading fees…
        </p>
      )}

      {fees && (
        <section aria-label="Amount due" className="rounded-surface border border-rule bg-white p-5 shadow-surface">
          {due.length === 0 ? (
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-8 w-8 shrink-0 text-present" />
              <div>
                <p className="font-display text-2xl font-extrabold text-present">All paid</p>
                <p className="text-sm text-slate-600">No fees are pending right now.</p>
              </div>
            </div>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-500">Total due</p>
              <p className="mt-1 font-display text-4xl font-extrabold text-navy">{formatCurrency(total)}</p>
              <p className="mt-1 text-sm text-slate-600">
                {due.length} {due.length === 1 ? "fee" : "fees"} pending
                {overdueCount > 0 && <span className="font-semibold text-absent"> · {overdueCount} overdue</span>}
              </p>
              <button
                onClick={() => pay(next)}
                disabled={payingKey !== null}
                className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-control bg-academic px-4 text-base font-bold text-white transition hover:bg-academic-light disabled:opacity-60 sm:w-auto sm:min-w-[260px]"
              >
                {payingKey === next.key && <Loader2 className="h-4 w-4 animate-spin" />}
                Pay {formatCurrency(next.remainingAmount)} now
              </button>
              <p className="mt-2 text-sm text-slate-500">{due.length > 1 ? `Pays the earliest due fee: ${next.title}. Pay the others from the list below.` : next.title}</p>
            </>
          )}
        </section>
      )}

      {fees && due.length > 0 && (
        <section aria-labelledby="due-heading">
          <h2 id="due-heading" className="mb-3 font-display text-lg font-extrabold text-navy">
            Fees to pay
          </h2>
          <ul className="space-y-3">
            {due.map((i) => (
              <li key={i.key} className={`rounded-surface border bg-white p-4 shadow-surface ${i.overdue ? "border-absent/40" : "border-rule"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-navy">{i.title}</p>
                    <p className={`mt-0.5 text-sm ${i.overdue ? "font-semibold text-absent" : "text-slate-500"}`}>
                      {i.overdue ? "Overdue since" : "Due"} {formatDate(i.dueDate)}
                    </p>
                    {i.paidAmount > 0 && <p className="mt-0.5 text-sm text-slate-500">{formatCurrency(i.paidAmount)} already paid</p>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(i.overdue ? "OVERDUE" : i.status)}`}>{humanize(i.overdue ? "OVERDUE" : i.status)}</span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="font-display text-xl font-extrabold text-navy">{formatCurrency(i.remainingAmount)}</p>
                  <button
                    onClick={() => pay(i)}
                    disabled={payingKey !== null}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-control bg-gold px-5 text-sm font-bold text-navy transition hover:bg-gold-light disabled:opacity-60"
                  >
                    {payingKey === i.key && <Loader2 className="h-4 w-4 animate-spin" />}
                    Pay {formatCurrency(i.remainingAmount)}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {fees && <UpiPaySection monthlyFees={fees.monthlyFees} extraFees={fees.extraFees} studentId={onlyThisStudentsPayments ? studentId ?? undefined : undefined} onDone={load} />}

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="mb-3 font-display text-lg font-extrabold text-navy">
          Payment history
        </h2>
        {!payments && (
          <p role="status" className="flex items-center gap-2 text-sm text-neutral-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        )}
        {payments && payments.length === 0 && (
          <p className="rounded-surface border border-dashed border-rule bg-white px-4 py-8 text-center text-sm text-neutral-500">
            No payments yet. Receipts will appear here after you pay.
          </p>
        )}

        {payments && payments.length > 0 && (
          <>
            {/* Phones: one card per payment */}
            <ul className="space-y-3 md:hidden">
              {payments.map((p) => (
                <li key={p.id} className="rounded-surface border border-rule bg-white p-4 shadow-surface">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-xl font-extrabold text-navy">{formatCurrency(p.amount)}</p>
                      <p className="mt-0.5 text-sm text-slate-500">
                        {formatDate(p.paidAt ?? p.createdAt)} · {p.gateway === "RAZORPAY" ? "Online" : humanize(p.method)}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(p.status)}`}>{humanize(p.status)}</span>
                  </div>
                  {p.status === "PAID" && (
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => viewReceipt(p.id)} className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-control border border-rule text-sm font-semibold text-navy">
                        <ReceiptIcon className="h-4 w-4" /> View receipt
                      </button>
                      <button onClick={() => downloadReceipt(p.id)} disabled={downloadingId === p.id} className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-control border border-rule text-sm font-semibold text-navy disabled:opacity-50">
                        {downloadingId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} PDF
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto rounded-surface border border-rule bg-white shadow-surface md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-rule bg-neutral-50 text-xs text-neutral-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Amount</th>
                    <th className="px-5 py-3 font-semibold">Method</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">
                      <span className="sr-only">Receipt</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-3 text-neutral-600">{formatDate(p.paidAt ?? p.createdAt)}</td>
                      <td className="px-5 py-3 font-semibold text-navy">{formatCurrency(p.amount)}</td>
                      <td className="px-5 py-3 text-neutral-600">{p.gateway === "RAZORPAY" ? "Online" : humanize(p.method)}</td>
                      <td className="px-5 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(p.status)}`}>{humanize(p.status)}</span>
                      </td>
                      <td className="px-5 py-3">
                        {p.status === "PAID" && (
                          <div className="flex items-center gap-4">
                            <button onClick={() => viewReceipt(p.id)} className="flex items-center gap-1 text-sm font-semibold text-academic hover:underline">
                              <ReceiptIcon className="h-4 w-4" /> View
                            </button>
                            <button onClick={() => downloadReceipt(p.id)} disabled={downloadingId === p.id} className="flex items-center gap-1 text-sm font-semibold text-academic hover:underline disabled:opacity-50">
                              {downloadingId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} PDF
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} onDownload={() => downloadReceipt(receipt.paymentId)} />}
    </div>
  );
}

function ReceiptModal({ receipt, onClose, onDownload }: { receipt: ReceiptData; onClose: () => void; onDownload: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/60 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Payment receipt" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-surface bg-white p-5 shadow-2xl sm:rounded-surface sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-lg font-extrabold text-navy">{receipt.school.name}</p>
            <p className="text-sm text-neutral-500">Receipt {receipt.receiptNumber ?? ""}</p>
          </div>
          <button onClick={onClose} aria-label="Close receipt" className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center rounded-control text-neutral-500 hover:bg-neutral-100 hover:text-navy">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-control bg-present-soft px-4 py-3 text-center">
          <p className="text-sm font-semibold text-present">{humanize(receipt.status)}</p>
          <p className="font-display text-3xl font-extrabold text-present">{formatCurrency(receipt.amount)}</p>
        </div>

        <dl className="mt-4 space-y-2 text-sm">
          {receipt.student && <Row label="Student" value={receipt.student.name} />}
          {receipt.student && <Row label="Admission no." value={receipt.student.admissionNumber} />}
          {receipt.class && <Row label="Class" value={`${receipt.class}${receipt.section ? " — " + receipt.section : ""}`} />}
          {receipt.feeType && <Row label="Fee type" value={humanize(receipt.feeType)} />}
          {receipt.feeMonth && <Row label="Month" value={monthName(receipt.feeMonth)} />}
          {receipt.remainingAfterThisPayment !== null && receipt.remainingAfterThisPayment > 0.01 && <Row label="Balance left" value={formatCurrency(receipt.remainingAfterThisPayment)} />}
          <Row label="Paid by" value={receipt.paymentCategory === "Offline" ? `Offline, ${humanize(receipt.method)}` : "Online (Razorpay)"} />
          <Row label="Transaction ID" value={receipt.transactionId ?? "—"} mono />
          <Row label="Date" value={formatDate(receipt.paymentDate)} />
        </dl>

        <button onClick={onDownload} className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-control bg-academic text-base font-bold text-white hover:bg-academic-light">
          <Download className="h-4 w-4" /> Download PDF
        </button>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-b border-rule pb-2">
      <dt className="text-neutral-500">{label}</dt>
      <dd className={`text-right font-medium text-navy ${mono ? "break-all font-mono text-xs" : ""}`}>{value}</dd>
    </div>
  );
}
