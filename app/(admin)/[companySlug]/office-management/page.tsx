"use client";

import React from "react";
import { useParams } from "next/navigation";
import {
  BookUser,
  Building2,
  CalendarCheck,
  Calculator,
  Car,
  ClipboardList,
  Landmark,
  Lightbulb,
  NotebookPen,
  Receipt,
  Users,
  Wallet,
  Wifi,
} from "lucide-react";
import WorkListCard from "@/components/admin/WorkListCard";
import { EXPENSE_BOOKS } from "@/lib/officeExpenses";

export default function OfficeManagementPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const base = `/${companySlug}/office-management`;
  const { STATIONERY, ELECTRICITY, INTERNET, OFFICE, RENT } = EXPENSE_BOOKS;

  const cards = [
    {
      href: `${base}/employees`,
      title: "1. Employee Details",
      note: "Office employee register. A to E below sit under this.",
      icon: Users,
    },
    { href: `${base}/attendance`, title: "A. Attendance", note: "Daily attendance of employees.", icon: CalendarCheck },
    { href: `${base}/dsr`, title: "B. DSR", note: "Daily Service Record — task name, time taken, and description.", icon: NotebookPen },
    { href: `${base}/salary`, title: "C. Salary Payment", note: "Monthly salary, advance and bonus paid.", icon: Wallet },
    { href: `${base}/ledger`, title: "D. Individual Ledger", note: "Due, paid and balance of one employee.", icon: BookUser },
    { href: `${base}/employee-expenses`, title: "E. Total Expenses", note: "Money paid to all office employees.", icon: Receipt },
    { href: `${base}/expenses/${STATIONERY.slug}`, title: `2. ${STATIONERY.title}`, note: STATIONERY.note, icon: ClipboardList },
    {
      href: `${base}/vehicles`,
      title: "3. Vehicles Details",
      note: "Vehicle history, log book, fuel, services and total expenses.",
      icon: Car,
    },
    { href: `${base}/expenses/${ELECTRICITY.slug}`, title: `4. ${ELECTRICITY.title}`, note: ELECTRICITY.note, icon: Lightbulb },
    { href: `${base}/expenses/${INTERNET.slug}`, title: `5. ${INTERNET.title}`, note: INTERNET.note, icon: Wifi },
    { href: `${base}/expenses/${OFFICE.slug}`, title: `6. ${OFFICE.title}`, note: OFFICE.note, icon: Building2 },
    { href: `${base}/expenses/${RENT.slug}`, title: `7. ${RENT.title}`, note: RENT.note, icon: Landmark },
    { href: `${base}/total`, title: "8. Total Expedition", note: "Month-wise total of everything above.", icon: Calculator },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Office Management</h1>
        <p className="text-sm text-slate-500">Office employees, salary, vehicles, bills and total expenses.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map((item) => (
          <WorkListCard key={item.title} href={item.href} title={item.title} note={item.note} icon={item.icon} />
        ))}
      </div>
    </div>
  );
}
