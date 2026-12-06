"use client";

import { PortalShell } from "@/components/portal-shell";
import { ChangePasswordForm } from "@/components/change-password-form";
import { PARENT_NAV } from "@/lib/parent-nav";

export default function ParentSettingsPage() {
  return (
    <PortalShell navItems={PARENT_NAV} loginPath="/parent/login" allowedRoles={["PARENT"]} portalLabel="Parent Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Settings</h1>
      </div>
      <div className="p-4 sm:p-8">
        <ChangePasswordForm />
      </div>
    </PortalShell>
  );
}
