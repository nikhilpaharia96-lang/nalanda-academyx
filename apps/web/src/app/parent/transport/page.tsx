"use client";

import { PortalShell } from "@/components/portal-shell";
import { ChildSwitcher } from "@/components/child-switcher";
import { useChildren } from "@/lib/child-context";
import { PARENT_NAV } from "@/lib/parent-nav";
import { TransportPanel } from "@/components/campus-panels";

export default function ParentTransportPage() {
  const { selectedChildId } = useChildren();
  return (
    <PortalShell navItems={PARENT_NAV} loginPath="/parent/login" allowedRoles={["PARENT"]} portalLabel="Parent Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Transport</h1>
      </div>
      <div className="p-4 sm:p-8">
        <ChildSwitcher />
        {selectedChildId && <TransportPanel key={selectedChildId} studentId={selectedChildId} />}
      </div>
    </PortalShell>
  );
}
