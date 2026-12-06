"use client";

import { StudentShell } from "@/components/student-shell";
import { FeesPanel } from "@/components/fees-panel";
import { useAuth } from "@/lib/auth-context";
import { STUDENT_NAV } from "@/lib/student-nav";

export default function StudentFeesPage() {
  const { user } = useAuth();

  return (
    <StudentShell navItems={STUDENT_NAV} loginPath="/student/login" allowedRoles={["STUDENT"]} portalLabel="Student Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Fees &amp; Payments</h1>
      </div>
      <div className="mx-auto max-w-3xl p-4 sm:p-8">
        <FeesPanel studentId={user?.profileId} studentName={user?.email ?? "Student"} studentEmail={user?.email} />
      </div>
    </StudentShell>
  );
}
