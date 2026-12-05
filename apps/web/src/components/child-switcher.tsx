"use client";

import { useChildren } from "@/lib/child-context";
import { Users } from "lucide-react";

export function ChildSwitcher() {
  const { children_, selectedChildId, setSelectedChildId, loading } = useChildren();

  if (loading) return null;
  if (children_.length === 0) {
    return (
      <p className="mb-4 rounded-control bg-late-soft px-4 py-3 text-sm text-late">
        No children are linked to your account yet. Contact the school office.
      </p>
    );
  }

  // One child: the page heading already names them, so no switcher is needed.
  if (children_.length === 1) return null;

  return (
    <div className="mb-2 flex items-center gap-3">
      <Users className="h-4 w-4 text-academic" aria-hidden="true" />
      <label htmlFor="child-switcher" className="text-sm font-semibold text-slate-600">
        Child
      </label>
      <select
        id="child-switcher"
        value={selectedChildId ?? ""}
        onChange={(e) => setSelectedChildId(e.target.value)}
        className="min-h-[44px] flex-1 rounded-control border border-rule bg-white px-3 text-base font-semibold text-navy outline-none focus:border-academic"
      >
        {children_.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name.replace("(DEMO) ", "")} (Roll {c.rollNumber})
          </option>
        ))}
      </select>
    </div>
  );
}
