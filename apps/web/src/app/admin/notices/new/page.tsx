"use client";

import { AdminShell } from "@/components/admin-shell";
import { NoticeForm } from "../_components/NoticeForm";

export default function AdminAddNoticePage() {
  return (
    <AdminShell>
      <div className="border-b border-rule bg-white px-4 py-4 md:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Add Notice</h1>
      </div>
      <NoticeForm />
    </AdminShell>
  );
}
