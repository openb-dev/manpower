"use client";

import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ClipboardList, Users, Building2, CalendarCheck, Phone, CreditCard, FileText, IndianRupee, Award } from "lucide-react";

interface HrmHeaderProps {
  companySlug: string;
  activeTab: "applicants" | "employees" | "phone-book" | "id-cards" | "movement-orders" | "payslips" | "experience-certificates" | "sub-contracts" | "attendance";
}

export default function HrmHeader({ companySlug, activeTab }: HrmHeaderProps) {
  const tabs: {
    id: "applicants" | "employees" | "phone-book" | "id-cards" | "movement-orders" | "payslips" | "experience-certificates" | "sub-contracts" | "attendance";
    label: string;
    icon: LucideIcon;
    href: string;
    desc: string;
  }[] = [
    {
      id: "applicants",
      label: "New applicant",
      icon: ClipboardList,
      href: `/${companySlug}/applicants`,
      desc: "See forms. Shortlist or reject. After shortlist, make employee.",
    },
    {
      id: "employees",
      label: "Employees",
      icon: Users,
      href: `/${companySlug}/employees`,
      desc: "Permanent, contractual and sub-contractual staff.",
    },
    {
      id: "phone-book",
      label: "Phone book",
      icon: Phone,
      href: `/${companySlug}/phone-book`,
      desc: "Live contacts from the Employees table.",
    },
    {
      id: "id-cards",
      label: "ID Card",
      icon: CreditCard,
      href: `/${companySlug}/id-cards`,
      desc: "All employee fields, then view the ID card.",
    },
    {
      id: "movement-orders",
      label: "Movement Order",
      icon: FileText,
      href: `/${companySlug}/movement-orders`,
      desc: "Employee table fields, then view the movement order.",
    },
    {
      id: "payslips",
      label: "Payslip",
      icon: IndianRupee,
      href: `/${companySlug}/payslips`,
      desc: "Monthly pay slip for each employee.",
    },
    {
      id: "experience-certificates",
      label: "Experience Certificate",
      icon: Award,
      href: `/${companySlug}/experience-certificates`,
      desc: "Certificate for employees who have left or been terminated.",
    },
    {
      id: "sub-contracts",
      label: "Sub-Contractor",
      icon: Building2,
      href: `/${companySlug}/sub-contracts`,
      desc: "Parties registered from the application form.",
    },
    {
      id: "attendance",
      label: "Attendance",
      icon: CalendarCheck,
      href: `/${companySlug}/attendance`,
      desc: "Mark who came to work each day.",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] uppercase font-extrabold tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md mr-1">
        Employee Management
      </span>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            title={tab.desc}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition min-h-9 ${
              isActive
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
