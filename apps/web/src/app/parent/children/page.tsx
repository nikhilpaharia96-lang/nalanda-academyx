"use client";

import { PortalShell } from "@/components/portal-shell";
import { useChildren } from "@/lib/child-context";
import { PARENT_NAV } from "@/lib/parent-nav";
import { Loader2 } from "lucide-react";

export default function ParentChildrenPage() {
  const { children_, loading, selectedChildId, setSelectedChildId } = useChildren();

  return (
    <PortalShell navItems={PARENT_NAV} loginPath="/parent/login" allowedRoles={["PARENT"]} portalLabel="Parent Portal">
      <div className="border-b border-rule bg-white px-4 py-4 sm:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">My Children</h1>
      </div>

      <div className="p-4 sm:p-8">
        {loading && (
          <div className="flex items-center gap-2 text-neutral-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        )}
        {!loading && children_.length === 0 && (
          <p className="rounded-control border border-rule bg-white p-6 text-sm text-neutral-500">No children linked to your account yet. Contact the school office.</p>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {children_.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedChildId(c.id)}
              className={`rounded-control border p-5 text-left shadow-sm transition ${
                c.id === selectedChildId ? "border-academic bg-academic/5" : "border-rule bg-white hover:border-academic"
              }`}
            >
              <p className="font-display text-lg font-bold text-navy">{c.name.replace("(DEMO) ", "")}</p>
              <p className="font-mono text-xs text-neutral-500">{c.studentId}</p>
              <p className="mt-2 text-sm text-neutral-600">Roll {c.rollNumber} · {c.relationship}{c.isPrimary ? " · Primary" : ""}</p>
              {c.id === selectedChildId && <p className="mt-2 text-xs font-medium text-academic">Currently selected</p>}
            </button>
          ))}
        </div>
      </div>
    </PortalShell>
  );
}
