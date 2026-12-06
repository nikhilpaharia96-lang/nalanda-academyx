"use client";

import { AdminShell } from "@/components/admin-shell";
import { EventForm } from "../_components/EventForm";

export default function AdminAddEventPage() {
  return (
    <AdminShell>
      <div className="border-b border-rule bg-white px-4 py-4 md:px-8">
        <h1 className="font-display text-2xl font-extrabold text-navy">Add Event</h1>
      </div>
      <EventForm />
    </AdminShell>
  );
}
