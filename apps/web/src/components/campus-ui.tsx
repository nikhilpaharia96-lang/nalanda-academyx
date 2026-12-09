"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";

export const inputClass =
  "w-full rounded-control border border-neutral-300 bg-white px-3 py-2.5 text-sm text-navy placeholder:text-slate-400 focus:border-academic focus:outline-none focus:ring-2 focus:ring-academic/20";
export const primaryBtn =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control bg-academic px-4 py-2 text-sm font-semibold text-white transition hover:bg-academic-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-academic/40 active:translate-y-px disabled:opacity-60 md:min-h-[40px]";
export const ghostBtn =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy transition hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-academic/40 disabled:opacity-60 md:min-h-[36px]";

export const DAY_NAMES = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export interface AcademicYear { id: string; name: string; active: boolean }
export interface SchoolClass { id: string; name: string; displayOrder: number }
export interface Section { id: string; name: string; classId: string }
export interface Subject { id: string; name: string }

export const errMsg = (e: unknown, fallback = "Something went wrong") => (e instanceof ApiError ? e.message : fallback);

/** Page title block. `label` is kept for old call sites; the portal name is
 * already shown in the sidebar and top bar, so it is no longer repeated here. */
export function PageHeader({ title, icon: Icon, children, subtitle }: {
  title: string; icon: React.ComponentType<{ className?: string }>; children?: React.ReactNode; label?: string; subtitle?: string;
}) {
  return (
    <div className="border-b border-rule bg-white px-4 py-4 sm:px-6 md:px-8 md:py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-control bg-portal-soft p-2 text-academic"><Icon className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl font-extrabold text-navy sm:text-2xl">{title}</h1>
            {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ text = "Loading…" }: { text?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" /> {text}
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-control border border-absent/30 bg-absent-soft px-4 py-3 text-sm text-absent">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{message}</span>
    </div>
  );
}

/** Empty list: say what is missing and, when there is a next step, what to do. */
export function Empty({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className="rounded-surface border border-dashed border-neutral-300 bg-white px-4 py-10 text-center">
      <p className="text-sm font-medium text-slate-700">{text}</p>
      {hint && <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{hint}</p>}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

/** Loads the reference lists most admin screens need. */
export function useBaseData(opts: { subjects?: boolean } = {}) {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<AcademicYear[]>("/academic-years"),
      api.get<SchoolClass[]>("/classes"),
      api.get<Section[]>("/sections"),
      opts.subjects ? api.get<Subject[]>("/subjects") : Promise.resolve([] as Subject[]),
    ])
      .then(([y, c, s, sub]) => {
        setYears(y);
        setClasses(c.slice().sort((a, b) => a.displayOrder - b.displayOrder));
        setSections(s);
        setSubjects(sub);
      })
      .catch((e) => setError(errMsg(e, "Failed to load classes and years")))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { years, classes, sections, subjects, error, loading };
}

export interface StudentHit { id: string; name: string; studentId: string }

/** Type-ahead student search used by admin screens. */
export function StudentPicker({ value, onPick, label = "Student (type name or ID)" }: {
  value: StudentHit | null; onPick: (s: StudentHit | null) => void; label?: string;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<StudentHit[]>([]);

  useEffect(() => {
    if (value || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => {
      api.get<{ data: StudentHit[] }>(`/students?search=${encodeURIComponent(q)}&pageSize=8`).then((r) => setHits(r.data)).catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, value]);

  return (
    <div>
      <Field label={label}>
        <input
          className={inputClass}
          value={value ? `${value.name} (${value.studentId})` : q}
          onChange={(e) => { if (value) onPick(null); setQ(e.target.value); }}
        />
      </Field>
      {hits.length > 0 && (
        <div className="mt-1 rounded-md border border-neutral-200 bg-white">
          {hits.map((s) => (
            <button key={s.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-neutral-50" onClick={() => { onPick(s); setQ(""); setHits([]); }}>
              {s.name} <span className="text-neutral-400">{s.studentId}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
