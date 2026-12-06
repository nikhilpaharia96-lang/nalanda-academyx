"use client";

import { StudentShell } from "@/components/student-shell";
import { useAuth } from "@/lib/auth-context";
import { STUDENT_NAV } from "@/lib/student-nav";
import { LeavePanel } from "@/components/campus-panels";

export default function StudentLeavePage() {
  const { user } = useAuth();
  return (
    <StudentShell navItems={STUDENT_NAV} loginPath="/student/login" allowedRoles={["STUDENT"]} portalLabel="Student Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Leave</h1>
      </div>
      <div className="p-4 sm:p-8">{user?.profileId && <LeavePanel studentId={user.profileId} />}</div>
    </StudentShell>
  );
}
