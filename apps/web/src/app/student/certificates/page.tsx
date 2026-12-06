"use client";

import { StudentShell } from "@/components/student-shell";
import { STUDENT_NAV } from "@/lib/student-nav";
import { CertificatesPanel } from "@/components/campus-panels";

export default function StudentCertificatesPage() {
  return (
    <StudentShell navItems={STUDENT_NAV} loginPath="/student/login" allowedRoles={["STUDENT"]} portalLabel="Student Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Certificates</h1>
      </div>
      <div className="p-4 sm:p-8"><CertificatesPanel /></div>
    </StudentShell>
  );
}
