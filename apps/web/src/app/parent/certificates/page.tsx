"use client";

import { PortalShell } from "@/components/portal-shell";
import { ChildSwitcher } from "@/components/child-switcher";
import { useChildren } from "@/lib/child-context";
import { PARENT_NAV } from "@/lib/parent-nav";
import { CertificatesPanel } from "@/components/campus-panels";

export default function ParentCertificatesPage() {
  const { selectedChildId } = useChildren();
  return (
    <PortalShell navItems={PARENT_NAV} loginPath="/parent/login" allowedRoles={["PARENT"]} portalLabel="Parent Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Certificates</h1>
      </div>
      <div className="p-4 sm:p-8">
        <ChildSwitcher />
        {selectedChildId && <CertificatesPanel key={selectedChildId} studentId={selectedChildId} />}
      </div>
    </PortalShell>
  );
}
