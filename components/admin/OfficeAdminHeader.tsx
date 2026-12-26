"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Building2, CalendarCheck, NotebookPen, Users } from "lucide-react";

const TABS: {
  id: "home" | "employees" | "attendance" | "dsr";
  label: string;
  href: string;
  icon: LucideIcon;
}[] = [
  { id: "home", label: "Office Management", href: "", icon: Building2 },
  { id: "employees", label: "Employee Details", href: "/employees", icon: Users },
  { id: "attendance", label: "Attendance", href: "/attendance", icon: CalendarCheck },
  { id: "dsr", label: "DSR", href: "/dsr", icon: NotebookPen },
];

export default function OfficeAdminHeader({
  companySlug,
  activeTab,
}: {
  companySlug: string;
  activeTab: (typeof TABS)[number]["id"];
}) {
  const base = `/${companySlug}/office-management`;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] uppercase font-extrabold tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md mr-1">
        Office Management
      </span>
      {TABS.map((tab) => {
        const active = tab.id === activeTab;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.id}
            href={`${base}${tab.href}`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition min-h-9 ${
              active
                ? "bg-blue-600 border-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
