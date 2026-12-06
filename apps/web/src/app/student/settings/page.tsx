"use client";

import { StudentShell } from "@/components/student-shell";
import { ChangePasswordForm } from "@/components/change-password-form";
import { STUDENT_NAV } from "@/lib/student-nav";

export default function StudentSettingsPage() {
  return (
    <StudentShell navItems={STUDENT_NAV} loginPath="/student/login" allowedRoles={["STUDENT"]} portalLabel="Student Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Settings</h1>
      </div>
      <div className="p-4 sm:p-8">
        <ChangePasswordForm />
      </div>
    </StudentShell>
  );
}
