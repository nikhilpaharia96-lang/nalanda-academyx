"use client";

import { PortalShell } from "@/components/portal-shell";
import { ChildSwitcher } from "@/components/child-switcher";
import { FeesPanel } from "@/components/fees-panel";
import { useChildren } from "@/lib/child-context";
import { useAuth } from "@/lib/auth-context";
import { PARENT_NAV } from "@/lib/parent-nav";

export default function ParentFeesPage() {
  const { user } = useAuth();
  const { selectedChildId, children_ } = useChildren();
  const child = children_.find((c) => c.id === selectedChildId);

  return (
    <PortalShell navItems={PARENT_NAV} loginPath="/parent/login" allowedRoles={["PARENT"]} portalLabel="Parent Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Fees &amp; Payments</h1>
        {child && <p className="mt-0.5 text-sm text-slate-600">{child.name.replace("(DEMO) ", "")}</p>}
      </div>
      <div className="mx-auto max-w-3xl p-4 sm:p-8">
        <ChildSwitcher />
        {selectedChildId && (
          <FeesPanel
            key={selectedChildId}
            studentId={selectedChildId}
            studentName={child?.name ?? "Student"}
            studentEmail={user?.email}
            onlyThisStudentsPayments
          />
        )}
      </div>
    </PortalShell>
  );
}
