"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TeacherShell } from "@/components/teacher-shell";
import { TEACHER_NAV } from "@/lib/teacher-nav";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api-client";
import { PortalBanner } from "@/components/portal-banner";
import { CalendarOff, ChevronRight, ClipboardCheck, Loader2, NotebookPen, QrCode, Wallet } from "lucide-react";

interface Assignment {
  id: string;
  classId: string;
  sectionId: string;
  subject: string;
  academicYearId: string;
}
interface ClassRow { id: string; name: string }
interface SectionRow { id: string; name: string; classId: string }
interface TeacherProfile { name: string; subject: string | null; department: string | null }

const SHORTCUTS = [
  { href: "/teacher/homework", label: "Homework", icon: NotebookPen },
  { href: "/teacher/leave", label: "Leave requests", icon: CalendarOff },
  { href: "/teacher/attendx", label: "Smart attendance", icon: QrCode },
  { href: "/teacher/payslips", label: "Payslips", icon: Wallet },
];

function greeting(d: Date) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function TeacherDashboardPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [pendingLeave, setPendingLeave] = useState(0);

  useEffect(() => {
    if (!user?.profileId) return;
    api.get<TeacherProfile>(`/teachers/${user.profileId}`).then(setProfile).catch(() => {});
    api.get<{ id: string }[]>("/leave?status=PENDING").then((r) => setPendingLeave(r.length)).catch(() => {});
    Promise.all([
      api.get<Assignment[]>(`/teachers/${user.profileId}/assignments`),
      api.get<ClassRow[]>("/classes"),
      api.get<SectionRow[]>("/sections"),
    ])
      .then(([a, c, s]) => {
        setAssignments(a);
        setClasses(c);
        setSections(s);
      })
      .catch(() => setAssignments([]));
  }, [user?.profileId]);

  const className = (id: string) => classes.find((c) => c.id === id)?.name ?? id;
  const sectionName = (id: string) => sections.find((s) => s.id === id)?.name ?? id;

  // Group by class + section so a teacher who teaches two subjects to 10-A sees one row, with both subjects.
  const rows = (() => {
    const map = new Map<string, { classId: string; sectionId: string; subjects: string[] }>();
    for (const a of assignments ?? []) {
      const key = `${a.classId}:${a.sectionId}`;
      const row = map.get(key) ?? { classId: a.classId, sectionId: a.sectionId, subjects: [] };
      if (!row.subjects.includes(a.subject)) row.subjects.push(a.subject);
      map.set(key, row);
    }
    return Array.from(map.values());
  })();

  const now = new Date();
  const first = profile ? profile.name.replace("(DEMO) ", "").split(" ")[0] : "";
  const role = [profile?.subject, profile?.department].filter(Boolean).join(" · ");

  return (
    <TeacherShell navItems={TEACHER_NAV} loginPath="/teacher/login" allowedRoles={["TEACHER"]} portalLabel="Teacher Portal">
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-5 sm:px-6">
        <PortalBanner
          title={`${greeting(now)}${first ? `, ${first}` : ""}`}
          subtitle={`${now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}${role ? ` · ${role}` : ""}`}
        />

        {/* The one thing most teachers open this for */}
        <section aria-labelledby="classes-heading" className="overflow-hidden rounded-surface border border-rule bg-white shadow-surface">
          <div className="flex items-center gap-2 border-b border-rule px-4 py-3">
            <ClipboardCheck className="h-5 w-5 text-academic" />
            <h3 id="classes-heading" className="font-display text-lg font-extrabold text-navy">
              Take attendance
            </h3>
          </div>

          {!assignments && (
            <p role="status" className="flex items-center gap-2 px-4 py-5 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading your classes…
            </p>
          )}
          {assignments && rows.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="font-display text-lg font-extrabold text-navy">No classes assigned yet</p>
              <p className="mx-auto mt-1 max-w-xs text-sm text-slate-600">Ask the school admin to assign you a class, section and subject.</p>
            </div>
          )}

          <ul className="divide-y divide-rule">
            {rows.map((r) => (
              <li key={`${r.classId}:${r.sectionId}`}>
                <Link
                  href={`/teacher/attendance?classId=${r.classId}&sectionId=${r.sectionId}`}
                  className="flex items-center gap-3 px-4 py-4 transition hover:bg-portal-soft/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-extrabold text-navy">
                      {className(r.classId)} — {sectionName(r.sectionId)}
                    </p>
                    <p className="truncate text-sm text-slate-500">{r.subjects.join(", ")}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 rounded-control bg-navy px-3.5 py-2.5 text-sm font-bold text-white">
                    Open register <ChevronRight className="h-4 w-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Shortcuts">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SHORTCUTS.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex h-full items-center gap-3 rounded-surface border border-rule bg-white px-3.5 py-3.5 text-sm font-semibold text-navy shadow-surface transition hover:border-academic/40"
                >
                  <span className="rounded-control bg-portal-soft p-2 text-academic">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="flex-1">{label}</span>
                  {href === "/teacher/leave" && pendingLeave > 0 && (
                    <span aria-label={`${pendingLeave} waiting`} className="rounded-full bg-late-soft px-2 py-0.5 text-xs font-bold text-late">{pendingLeave}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </TeacherShell>
  );
}
