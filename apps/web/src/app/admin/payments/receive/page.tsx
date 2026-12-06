"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { api, ApiError, downloadFile } from "@/lib/api-client";
import { OFFLINE_METHODS, formatCurrency, formatDate, humanize } from "@/lib/fees";
import { Search, Loader2, CheckCircle2, UserRound, Download } from "lucide-react";

interface StudentHit {
  id: string;
  studentId: string;
  admissionNumber: string;
  name: string;
  classId: string;
  sectionId: string;
}
interface UnpaidFee {
  id: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string;
  status: string;
  feeType: string | null;
  frequency: string | null;
  month?: number | null;
  kind: "monthlyFee" | "extraFee";
  title?: string;
}

export default function ReceivePaymentPage() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<StudentHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [student, setStudent] = useState<StudentHit | null>(null);

  const [fees, setFees] = useState<UnpaidFee[]>([]);
  const [feesLoading, setFeesLoading] = useState(false);
  const [selectedFee, setSelectedFee] = useState<UnpaidFee | null>(null);

  const [amount, setAmount] = useState("");
  const [gateway, setGateway] = useState("OFFLINE_CASH");
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [referenceNote, setReferenceNote] = useState("");
  const [chequeNumber, setChequeNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [receivedByName, setReceivedByName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ receiptNumber: string; paymentId: string; amount: number; studentName: string } | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    setSearching(true);
    const timeout = setTimeout(() => {
      api
        .get<{ data: StudentHit[] }>(`/students?search=${encodeURIComponent(query)}&pageSize=8`)
        .then((r) => setHits(r.data))
        .catch(() => setHits([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(timeout);
  }, [query]);

  function selectStudent(s: StudentHit) {
    setStudent(s);
    setHits([]);
    setQuery("");
    setSelectedFee(null);
    setFeesLoading(true);
    api
      .get<{ monthlyFees: any[]; extraFees: any[] }>(`/fees/student/${s.id}`)
      .then((res) => {
        const unpaidStatuses = ["PENDING", "PARTIALLY_PAID", "OVERDUE"];
        const monthly: UnpaidFee[] = res.monthlyFees
          .filter((f) => unpaidStatuses.includes(f.status))
          .map((f) => ({ ...f, kind: "monthlyFee" as const }));
        const extra: UnpaidFee[] = res.extraFees
          .filter((f) => unpaidStatuses.includes(f.status))
          .map((f) => ({ ...f, kind: "extraFee" as const, feeType: f.title }));
        const all = [...monthly, ...extra].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
        setFees(all);
        if (all.length === 1) selectFee(all[0]); // nothing to choose, save a tap
      })
      .catch(() => setFees([]))
      .finally(() => setFeesLoading(false));
  }

  function selectFee(f: UnpaidFee) {
    setSelectedFee(f);
    setAmount(String(f.remainingAmount));
  }

  async function submit() {
    if (!student || !selectedFee) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post<{ payment: { id: string }; receipt: { receiptNumber: string } }>("/payments/offline", {
        studentId: student.id,
        studentFeeId: selectedFee.kind === "monthlyFee" ? selectedFee.id : undefined,
        extraFeeId: selectedFee.kind === "extraFee" ? selectedFee.id : undefined,
        amount: Number(amount),
        gateway,
        referenceNote: referenceNote || undefined,
        chequeNumber: gateway === "OFFLINE_CHEQUE" ? chequeNumber : undefined,
        bankName: gateway === "OFFLINE_CHEQUE" ? bankName : undefined,
        receivedByName: receivedByName || undefined,
        paidAt: paidAt ? new Date(paidAt).toISOString() : undefined,
      });
      setSuccess({ receiptNumber: res.receipt.receiptNumber, paymentId: res.payment.id, amount: Number(amount), studentName: student.name });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to record payment");
    } finally {
      setSaving(false);
    }
  }

  async function downloadReceipt(paymentId: string) {
    setDownloading(true);
    try {
      await downloadFile(`/payments/${paymentId}/receipt/pdf`, `receipt-${paymentId}.pdf`);
    } catch {
      setError("Could not download the receipt. Open it from Payments > Receipts.");
    } finally {
      setDownloading(false);
    }
  }

  function resetAll() {
    setStudent(null);
    setFees([]);
    setSelectedFee(null);
    setAmount("");
    setReferenceNote("");
    setChequeNumber("");
    setBankName("");
    setReceivedByName("");
    setSuccess(null);
    setError(null);
  }

  const amountNum = Number(amount);
  const overpay = selectedFee ? amountNum > selectedFee.remainingAmount + 0.001 : false;
  const balanceAfter = selectedFee ? Math.max(0, selectedFee.remainingAmount - (amountNum > 0 ? amountNum : 0)) : 0;
  const input = "mt-1 min-h-[48px] w-full rounded-control border border-rule bg-white px-3 text-base text-navy outline-none focus:border-academic";

  return (
    <AdminShell>
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Receive payment</h1>
        <p className="mt-0.5 text-sm text-slate-600">Record cash, UPI, bank or cheque payments taken at the office.</p>
      </div>

      <div className="mx-auto max-w-3xl p-4 sm:p-8">
        {success ? (
          <div role="status" className="rounded-surface border border-present/30 bg-present-soft p-6 text-center sm:p-8">
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-present" />
            <h2 className="font-display text-2xl font-extrabold text-navy">{formatCurrency(success.amount)} recorded</h2>
            <p className="mt-1 text-slate-700">
              {success.studentName} · Receipt <span className="font-mono font-semibold">{success.receiptNumber}</span>
            </p>
            {error && <p role="alert" className="mt-3 text-sm text-absent">{error}</p>}
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                onClick={() => downloadReceipt(success.paymentId)}
                disabled={downloading}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-control bg-navy px-5 text-base font-bold text-white hover:bg-navy/90 disabled:opacity-60"
              >
                {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download receipt
              </button>
              <button onClick={resetAll} className="min-h-[48px] rounded-control border border-rule bg-white px-5 text-base font-bold text-navy hover:bg-neutral-50">
                Record another payment
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Step 1: Student */}
            <section className="rounded-surface border border-rule bg-white p-5 shadow-surface">
              <StepTitle n={1} title="Find the student" done={!!student} />
              {student ? (
                <div className="flex items-center justify-between gap-3 rounded-control bg-portal-soft px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-navy">{student.name}</p>
                    <p className="text-sm text-slate-600">{student.studentId} · Admission {student.admissionNumber}</p>
                  </div>
                  <button onClick={resetAll} className="min-h-[44px] shrink-0 px-2 text-sm font-semibold text-academic hover:underline">
                    Change
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Name, student ID or admission number"
                    aria-label="Search student"
                    autoFocus
                    className="min-h-[48px] w-full rounded-control border border-rule bg-white pl-9 pr-10 text-base outline-none focus:border-academic"
                  />
                  {searching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-neutral-400" />}
                  {query.trim().length >= 2 && !searching && hits.length === 0 && <p className="mt-2 text-sm text-slate-500">No student found for &ldquo;{query}&rdquo;.</p>}
                  {hits.length > 0 && (
                    <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-control border border-rule bg-white shadow-lg">
                      {hits.map((h) => (
                        <li key={h.id}>
                          <button onClick={() => selectStudent(h)} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-portal-soft">
                            <UserRound className="h-4 w-4 shrink-0 text-neutral-400" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-navy">{h.name}</span>
                              <span className="block text-sm text-slate-500">{h.studentId} · Admission {h.admissionNumber}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            {/* Step 2: Fee */}
            {student && (
              <section className="rounded-surface border border-rule bg-white p-5 shadow-surface">
                <StepTitle n={2} title="Choose the fee" done={!!selectedFee} />
                {feesLoading && <p role="status" className="flex items-center gap-2 text-sm text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading fees…</p>}
                {!feesLoading && fees.length === 0 && <p className="text-sm text-slate-600">This student has no pending fees.</p>}
                <ul className="space-y-2">
                  {fees.map((f) => {
                    const on = selectedFee?.id === f.id;
                    const late = f.status === "OVERDUE";
                    return (
                      <li key={f.id}>
                        <button
                          onClick={() => selectFee(f)}
                          aria-pressed={on}
                          className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-control border px-4 py-3 text-left transition ${on ? "border-academic bg-portal-soft ring-1 ring-academic" : "border-rule hover:bg-neutral-50"}`}
                        >
                          <span className="min-w-0">
                            <span className="block font-semibold text-navy">{humanize(f.feeType)}{f.month ? ` (${new Date(2000, f.month - 1, 1).toLocaleString("en-IN", { month: "short" })})` : ""}</span>
                            <span className={`block text-sm ${late ? "font-semibold text-absent" : "text-slate-500"}`}>
                              {late ? "Overdue since" : "Due"} {formatDate(f.dueDate)}
                              {f.paidAmount > 0 ? ` · ${formatCurrency(f.paidAmount)} paid of ${formatCurrency(f.amount)}` : ""}
                            </span>
                          </span>
                          <span className="shrink-0 text-right font-display text-lg font-extrabold text-navy">{formatCurrency(f.remainingAmount)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Step 3: Payment details */}
            {selectedFee && (
              <section className="rounded-surface border border-rule bg-white p-5 shadow-surface">
                <StepTitle n={3} title="Enter the payment" />
                {error && <p role="alert" className="mb-3 rounded-control bg-absent-soft px-4 py-3 text-sm font-medium text-absent">{error}</p>}

                <fieldset>
                  <legend className="text-sm font-semibold text-neutral-700">How did they pay?</legend>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {OFFLINE_METHODS.map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => setGateway(m.value)}
                        aria-pressed={gateway === m.value}
                        className={`min-h-[48px] rounded-control border text-sm font-bold transition ${gateway === m.value ? "border-navy bg-navy text-white" : "border-rule bg-white text-navy hover:bg-neutral-50"}`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="amt" className="block text-sm font-semibold text-neutral-700">Amount received (₹)</label>
                    <input id="amt" type="number" inputMode="decimal" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} text-lg font-bold ${overpay ? "border-absent" : ""}`} />
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
                      {overpay ? (
                        <span className="font-semibold text-absent">More than the {formatCurrency(selectedFee.remainingAmount)} due.</span>
                      ) : (
                        <span className="text-slate-600">Balance after this payment: <b className="text-navy">{formatCurrency(balanceAfter)}</b></span>
                      )}
                      {amountNum !== selectedFee.remainingAmount && (
                        <button type="button" onClick={() => setAmount(String(selectedFee.remainingAmount))} className="font-semibold text-academic hover:underline">Use full amount</button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="pdate" className="block text-sm font-semibold text-neutral-700">Payment date</label>
                    <input id="pdate" type="date" max={new Date().toISOString().slice(0, 10)} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className={input} />
                  </div>

                  {gateway === "OFFLINE_CHEQUE" && (
                    <>
                      <div>
                        <label htmlFor="chq" className="block text-sm font-semibold text-neutral-700">Cheque number</label>
                        <input id="chq" value={chequeNumber} onChange={(e) => setChequeNumber(e.target.value)} className={input} />
                      </div>
                      <div>
                        <label htmlFor="bank" className="block text-sm font-semibold text-neutral-700">Bank name</label>
                        <input id="bank" value={bankName} onChange={(e) => setBankName(e.target.value)} className={input} />
                      </div>
                    </>
                  )}

                  {(gateway === "OFFLINE_UPI" || gateway === "OFFLINE_BANK_TRANSFER") && (
                    <div className="sm:col-span-2">
                      <label htmlFor="ref" className="block text-sm font-semibold text-neutral-700">Transaction or reference number</label>
                      <input id="ref" value={referenceNote} onChange={(e) => setReferenceNote(e.target.value)} className={`${input} font-mono`} />
                    </div>
                  )}

                  <div>
                    <label htmlFor="by" className="block text-sm font-semibold text-neutral-700">Received by</label>
                    <input id="by" value={receivedByName} onChange={(e) => setReceivedByName(e.target.value)} placeholder="Defaults to your account" className={input} />
                  </div>

                  {gateway !== "OFFLINE_UPI" && gateway !== "OFFLINE_BANK_TRANSFER" && (
                    <div className="sm:col-span-2">
                      <label htmlFor="note" className="block text-sm font-semibold text-neutral-700">Note (optional)</label>
                      <textarea id="note" value={referenceNote} onChange={(e) => setReferenceNote(e.target.value)} rows={2} className="mt-1 w-full rounded-control border border-rule px-3 py-2 text-base outline-none focus:border-academic" />
                    </div>
                  )}
                </div>

                <button
                  onClick={submit}
                  disabled={saving || !(amountNum > 0) || overpay}
                  className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-control bg-navy px-5 text-base font-bold text-white hover:bg-navy/90 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {saving ? "Recording…" : amountNum > 0 && !overpay ? `Record ${formatCurrency(amountNum)} payment` : "Record payment"}
                </button>
              </section>
            )}
          </div>
        )}
      </div>
    </AdminShell>
  );
}

/** The three steps really are a sequence, so they are numbered. */
function StepTitle({ n, title, done }: { n: number; title: string; done?: boolean }) {
  return (
    <h2 className="mb-3 flex items-center gap-2.5 font-display text-lg font-extrabold text-navy">
      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${done ? "bg-present text-white" : "bg-portal-soft text-academic"}`}>
        {done ? <CheckCircle2 className="h-4 w-4" /> : n}
      </span>
      {title}
    </h2>
  );
}
