"use client";

import { StudentShell } from "@/components/student-shell";
import { Storefront } from "@/components/storefront";
import { useAuth } from "@/lib/auth-context";
import { STUDENT_NAV } from "@/lib/student-nav";

export default function StudentStorePage() {
  const { user } = useAuth();

  return (
    <StudentShell navItems={STUDENT_NAV} loginPath="/student/login" allowedRoles={["STUDENT"]} portalLabel="Student Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">School Store</h1>
      </div>

      <div className="p-8">
        {user?.profileId ? (
          <Storefront studentId={user.profileId} studentName={user.email} />
        ) : (
          <p className="text-sm text-neutral-500">Loading…</p>
        )}
      </div>
    </StudentShell>
  );
}
