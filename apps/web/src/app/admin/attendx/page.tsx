"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { AdminShell } from "@/components/admin-shell";
import { api } from "@/lib/api-client";
import { ErrorBox, PageHeader, StudentPicker, errMsg, primaryBtn } from "@/components/campus-ui";

interface StudentHit { id: string; name: string; studentId: string }

/** Admin hands each student a one-time code IN PERSON. Only that student's own login can use it to link their phone. */
export default function AdminAttendxPage() {
  const [student, setStudent] = useState<StudentHit | null>(null);
  const [issued, setIssued] = useState<{ code: string; expiresAt: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function issue() {
    if (!student) return;
    setBusy(true); setError(null); setIssued(null);
    try {
      const r = await api.post<{ code: string; expiresAt: string }>("/attendx/binding-codes", { studentId: student.id });
      setIssued({ ...r, name: student.name });
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <AdminShell>
      <PageHeader title="AttendX: link student phone" icon={KeyRound} />
      <div className="mx-auto max-w-xl space-y-4 p-6 md:p-8">
        <p className="text-sm text-neutral-600">
          Ek student ka phone sirf ek baar, office mein aamne-saamne link hota hai. Code banao, student ko do, wo apne AttendX page par daalega.
          Naya phone ho to naya code banao (purana phone apne aap hat jata hai).
        </p>
        {error && <ErrorBox message={error} />}
        <StudentPicker value={student} onPick={(s) => { setStudent(s); setIssued(null); }} />
        <button className={primaryBtn} disabled={!student || busy} onClick={issue}>{busy ? "Creating…" : "Create binding code"}</button>
        {issued && (
          <div className="rounded-surface border border-emerald-200 bg-emerald-50 p-5 text-center">
            <p className="text-sm text-emerald-800">Code for {issued.name}</p>
            <p className="my-2 select-all font-mono text-4xl font-bold tracking-widest text-emerald-900">{issued.code}</p>
            <p className="text-xs text-emerald-700">Ye code sirf abhi dikh raha hai. Valid till {new Date(issued.expiresAt).toLocaleString()}. Ek baar use hone par bekaar.</p>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
