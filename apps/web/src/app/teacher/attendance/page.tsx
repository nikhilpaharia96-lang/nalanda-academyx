"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TeacherShell } from "@/components/teacher-shell";
import { TEACHER_NAV } from "@/lib/teacher-nav";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api-client";
import { Check, ChevronRight, Loader2, QrCode, Search } from "lucide-react";

interface Assignment { id: string; classId: string; sectionId: string; subject: string; academicYearId: string }
interface ClassRow { id: string; name: string }
interface SectionRow { id: string; name: string; classId: string }
type Status = "PRESENT" | "ABSENT" | "LATE" | "LEAVE" | "NOT_MARKED";
interface RosterEntry { studentId: string; name: string; rollNumber: string; status: Status; remarks: string | null }

const todayStr = () => new Date().toLocaleDateString("sv");
const cleanName = (n: string) => n.replace("(DEMO) ", "").trim();

/** The three choices a teacher makes per student. "On leave" comes from an approved leave request. */
const CHOICES: { status: Exclude<Status, "NOT_MARKED" | "LEAVE">; short: string; label: string; on: string }[] = [
  { status: "PRESENT", short: "P", label: "Present", on: "bg-present text-white" },
  { status: "ABSENT", short: "A", label: "Absent", on: "bg-absent text-white" },
  { status: "LATE", short: "L", label: "Late", on: "bg-late text-white" },
];

function AttendanceContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();

  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [date, setDate] = useState(todayStr());
  const [roster, setRoster] = useState<RosterEntry[] | null>(null);
  const [saved, setSaved] = useState<Record<string, Status>>({});
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!user?.profileId) return;
    Promise.all([
      api.get<Assignment[]>(`/teachers/${user.profileId}/assignments`),
      api.get<ClassRow[]>("/classes"),
      api.get<SectionRow[]>("/sections"),
    ])
      .then(([a, c, s]) => {
        setAssignments(a);
        setClasses(c);
        setSections(s);
        const pre = a.find((x) => x.classId === searchParams.get("classId") && x.sectionId === searchParams.get("sectionId")) ?? a[0];
        setClassId(pre?.classId ?? "");
        setSectionId(pre?.sectionId ?? "");
      })
      .catch(() => setAssignments([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.profileId]);

  // One chip per class+section the teacher is assigned to (subjects of the same class collapse into one chip).
  const groups = useMemo(() => {
    const seen = new Map<string, Assignment>();
    for (const a of assignments ?? []) seen.set(`${a.classId}:${a.sectionId}`, seen.get(`${a.classId}:${a.sectionId}`) ?? a);
    return Array.from(seen.values());
  }, [assignments]);

  const asg = assignments?.find((a) => a.classId === classId && a.sectionId === sectionId);

  const loadRoster = useCallback(async () => {
    if (!asg) return;
    setRoster(null);
    setMessage(null);
    try {
      const data = await api.get<RosterEntry[]>(`/attendance/class/${asg.classId}/section/${asg.sectionId}?date=${date}`);
      setRoster(data);
      setSaved(Object.fromEntries(data.map((r) => [r.studentId, r.status])));
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Could not load the class list. Check your connection and try again." });
      setRoster([]);
    }
  }, [asg, date]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const setStatus = (studentId: string, status: Status) =>
    setRoster((prev) => prev?.map((r) => (r.studentId === studentId ? { ...r, status } : r)) ?? prev);

  const markAllPresent = () =>
    setRoster((prev) => prev?.map((r) => (r.status === "LEAVE" ? r : { ...r, status: "PRESENT" as Status })) ?? prev);

  async function save() {
    if (!asg || !roster) return;
    setSaving(true);
    setMessage(null);
    try {
      await api.post("/attendance/mark", {
        classId: asg.classId,
        sectionId: asg.sectionId,
        academicYearId: asg.academicYearId,
        date,
        records: roster
          .filter((r) => r.status !== "NOT_MARKED")
          .map((r) => ({ studentId: r.studentId, status: r.status, remarks: r.remarks?.trim() || undefined })),
      });
      await loadRoster();
      setMessage({ type: "success", text: "Attendance saved." });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Attendance was not saved. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  const tally = useMemo(() => {
    const r = roster ?? [];
    const count = (s: Status) => r.filter((x) => x.status === s).length;
    return { present: count("PRESENT"), absent: count("ABSENT"), late: count("LATE"), leave: count("LEAVE"), unmarked: count("NOT_MARKED"), total: r.length };
  }, [roster]);

  const dirty = useMemo(() => (roster ?? []).some((r) => saved[r.studentId] !== r.status), [roster, saved]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roster ?? [];
    return (roster ?? []).filter((r) => cleanName(r.name).toLowerCase().includes(q) || r.rollNumber.includes(q));
  }, [roster, query]);

  const className = (id: string) => classes.find((c) => c.id === id)?.name ?? id;
  const sectionName = (id: string) => sections.find((s) => s.id === id)?.name ?? id;
  const noAssignments = assignments !== null && assignments.length === 0;
  const isToday = date === todayStr();

  return (
    <TeacherShell navItems={TEACHER_NAV} loginPath="/teacher/login" allowedRoles={["TEACHER"]} portalLabel="Teacher Portal" title="Attendance">
      <div className="mx-auto max-w-2xl px-4 pt-4 sm:px-6">
        {noAssignments ? (
          <div className="rounded-surface border border-dashed border-neutral-300 bg-white px-5 py-10 text-center">
            <p className="font-semibold text-navy">No classes assigned yet</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">Ask the school admin to assign you a class, section and subject. They will show up here.</p>
          </div>
        ) : (
          <>
            {/* Which class, which day */}
            <section aria-label="Class and date">
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
                {groups.map((g) => {
                  const on = g.classId === classId && g.sectionId === sectionId;
                  return (
                    <button
                      key={`${g.classId}:${g.sectionId}`}
                      onClick={() => {
                        setClassId(g.classId);
                        setSectionId(g.sectionId);
                      }}
                      aria-pressed={on}
                      className={`shrink-0 rounded-control border px-4 py-2.5 text-sm font-semibold transition ${
                        on ? "border-navy bg-navy text-white" : "border-neutral-300 bg-white text-navy hover:border-navy/40"
                      }`}
                    >
                      {className(g.classId)} — {sectionName(g.sectionId)}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <label className="flex-1 text-sm font-semibold text-slate-600">
                  <span className="sr-only">Date</span>
                  <input
                    type="date"
                    value={date}
                    max={todayStr()}
                    onChange={(e) => setDate(e.target.value || todayStr())}
                    className="w-full rounded-control border border-neutral-300 bg-white px-3 py-2.5 text-base text-navy focus:border-academic focus:outline-none focus:ring-2 focus:ring-academic/20"
                  />
                </label>
                {!isToday && (
                  <button onClick={() => setDate(todayStr())} className="rounded-control px-3 py-2.5 text-sm font-semibold text-academic hover:bg-portal-soft">
                    Back to today
                  </button>
                )}
              </div>
            </section>

            {message && (
              <p
                role={message.type === "error" ? "alert" : "status"}
                className={`mt-3 flex items-center gap-2 rounded-control px-4 py-3 text-sm font-medium ${
                  message.type === "success" ? "bg-present-soft text-present" : "bg-absent-soft text-absent"
                }`}
              >
                {message.type === "success" && <Check className="h-4 w-4" />}
                {message.text}
              </p>
            )}

            {/* Register */}
            <section className="mt-4 overflow-hidden rounded-surface border border-rule bg-white shadow-surface">
              <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg font-extrabold text-navy">
                    {asg ? `${className(asg.classId)} — ${sectionName(asg.sectionId)}` : "Class"}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}
                    {roster ? ` · ${tally.total} students` : ""}
                  </p>
                </div>
                <button
                  onClick={markAllPresent}
                  disabled={!roster || roster.length === 0}
                  className="shrink-0 rounded-control border border-present/40 bg-present-soft px-3.5 py-2 text-sm font-bold text-present transition hover:bg-present hover:text-white disabled:opacity-50"
                >
                  Everyone present
                </button>
              </div>

              {roster && roster.length > 8 && (
                <div className="relative border-b border-rule">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Find a student by name or roll number"
                    className="w-full bg-transparent py-3 pl-11 pr-4 text-sm text-navy placeholder:text-slate-400 focus:bg-portal-soft/50 focus:outline-none"
                  />
                </div>
              )}

              {!roster && (
                <div role="status" className="flex items-center gap-2 p-5 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading class list…
                </div>
              )}
              {roster && roster.length === 0 && !message && (
                <p className="p-5 text-sm text-slate-500">No active students in this class. Students show up here once the admin marks them Active.</p>
              )}
              {roster && roster.length > 0 && shown.length === 0 && <p className="p-5 text-sm text-slate-500">No student matches “{query}”.</p>}

              <ul className="divide-y divide-rule">
                {shown.map((entry) => (
                  <li key={entry.studentId} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-8 shrink-0 text-right text-base font-semibold text-slate-400">{entry.rollNumber.padStart(2, "0")}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-navy">{cleanName(entry.name)}</p>
                      {entry.status === "LEAVE" && <p className="text-xs font-medium text-late">On approved leave</p>}
                    </div>
                    <div role="group" aria-label={`Attendance for ${cleanName(entry.name)}`} className="flex shrink-0 overflow-hidden rounded-control border border-neutral-300">
                      {CHOICES.map((c) => {
                        const on = entry.status === c.status;
                        return (
                          <button
                            key={c.status}
                            onClick={() => setStatus(entry.studentId, c.status)}
                            aria-pressed={on}
                            aria-label={c.label}
                            title={c.label}
                            className={`h-11 w-11 text-sm font-bold transition [&:not(:first-child)]:border-l [&:not(:first-child)]:border-neutral-300 ${
                              on ? c.on : "bg-white text-slate-500 hover:bg-neutral-100"
                            }`}
                          >
                            {c.short}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <Link
              href="/teacher/attendx"
              className="mt-4 flex items-center gap-3 rounded-surface border border-rule bg-white px-4 py-3 text-sm shadow-surface transition hover:border-academic/40"
            >
              <span className="rounded-control bg-portal-soft p-2 text-academic">
                <QrCode className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-navy">Take attendance with room codes</span>
                <span className="block text-slate-500">Students check in from their own phones; you confirm the result.</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </Link>
          </>
        )}
      </div>

      {/* Sticky tally + save, sitting above the phone tab bar */}
      {!noAssignments && roster && roster.length > 0 && (
        <div className="sticky bottom-[4.5rem] z-20 mt-4 md:bottom-0">
          <div className="mx-auto max-w-2xl px-4 sm:px-6">
            <div className="rounded-t-surface border border-b-0 border-rule bg-white p-3 shadow-bar md:mb-3 md:rounded-surface md:border-b">
              <div className="flex h-2 overflow-hidden rounded-full bg-neutral-200" aria-hidden="true">
                <span className="bg-present transition-all" style={{ width: `${(tally.present / tally.total) * 100}%` }} />
                <span className="bg-late transition-all" style={{ width: `${((tally.late + tally.leave) / tally.total) * 100}%` }} />
                <span className="bg-absent transition-all" style={{ width: `${(tally.absent / tally.total) * 100}%` }} />
              </div>
              <div className="mt-2 flex items-center gap-3">
                <div className="min-w-0 flex-1 text-sm text-slate-600">
                  <p className="flex flex-wrap gap-x-3 font-semibold">
                    <span className="text-present">{tally.present} present</span>
                    <span className="text-absent">{tally.absent} absent</span>
                    {tally.late > 0 && <span className="text-late">{tally.late} late</span>}
                  </p>
                  <p className="text-xs">
                    {tally.unmarked > 0 ? `${tally.unmarked} not marked yet and will be left out` : dirty ? "Unsaved changes" : "Saved"}
                  </p>
                </div>
                <button
                  onClick={save}
                  disabled={saving || !dirty}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-control bg-navy px-6 text-base font-bold text-white transition hover:bg-navy-light active:translate-y-px disabled:bg-neutral-300 disabled:text-slate-500"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {saving ? "Saving…" : dirty ? "Save attendance" : "Saved"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </TeacherShell>
  );
}

export default function TeacherAttendancePage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-academic" /></div>}>
      <AttendanceContent />
    </Suspense>
  );
}
