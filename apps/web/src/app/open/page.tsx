"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";

const HOME: Record<string, string> = {
  SUPER_ADMIN: "/admin/dashboard",
  ADMIN: "/admin/dashboard",
  ACCOUNTANT: "/admin/dashboard",
  TEACHER: "/teacher/dashboard",
  STUDENT: "/student/dashboard",
  PARENT: "/parent/dashboard",
};

/** Where alerts and the installed app icon land: the signed-in person's own dashboard, or the home page. */
export default function OpenPage() {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    window.location.replace(user ? HOME[user.role] ?? "/" : "/");
  }, [user, loading]);
  return <p role="status" className="p-8 text-center text-sm text-slate-500">Opening…</p>;
}
