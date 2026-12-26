"use client";

import React from "react";
import { useParams } from "next/navigation";
import {
  CalendarCheck,
  Car,
  ClipboardList,
  FileText,
  Landmark,
  Lightbulb,
  NotebookPen,
  Receipt,
  Users,
  Wallet,
  Wifi,
} from "lucide-react";
import OfficeAdminHeader from "@/components/admin/OfficeAdminHeader";
import WorkListCard from "@/components/admin/WorkListCard";

export default function OfficeManagementPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const base = `/${companySlug}/office-management`;

  const ready = [
    {
      href: `${base}/employees`,
      title: "1. Employee Details",
      note: "Office employee register. Attendance and DSR sit under this.",
      icon: Users,
    },
    {
      href: `${base}/attendance`,
      title: "A. Attendance",
      note: "Daily attendance of employees.",
      icon: CalendarCheck,
    },
    {
      href: `${base}/dsr`,
      title: "B. DSR",
      note: "Each employee fills task name, duration, and details.",
      icon: NotebookPen,
    },
  ];

  const later = [
    { title: "C. Salary Payment", note: "Salary paid to each employee.", icon: Wallet },
    { title: "D. Individual Ledger", note: "Person-wise office ledger.", icon: FileText },
    { title: "E. Total Expenses", note: "Total employee expenses.", icon: Receipt },
    { title: "2. Office Stationery / Others Expenses", note: "Stationery and other office costs.", icon: ClipboardList },
    { title: "3. Vehicles Details", note: "History, log book, fuel, and service.", icon: Car },
    { title: "4. Electricity Payment Details", note: "Electricity bills and payments.", icon: Lightbulb },
    { title: "5. Internet Payment Details", note: "Internet bills and payments.", icon: Wifi },
    { title: "6. Office & others Expenses", note: "Other office expenses.", icon: Landmark },
    { title: "7. Rent & others Expense", note: "Rent and related payments.", icon: Landmark },
    { title: "8. Total Expedition", note: "Combined office management total.", icon: Wallet },
  ];

  return (
    <div className="space-y-6">
      <OfficeAdminHeader companySlug={companySlug} activeTab="home" />
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Office Management</h1>
        <p className="text-sm text-slate-500">Employee details, attendance, and the daily status report.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {ready.map((item) => (
          <WorkListCard key={item.title} href={item.href} title={item.title} note={item.note} icon={item.icon} />
        ))}
      </div>

      <div>
        <h2 className="text-sm font-bold text-slate-700 mb-3">Later</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {later.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-600">
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-700">{item.title}</span>
                  <span className="mt-1 block text-xs text-slate-500">{item.note}</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
