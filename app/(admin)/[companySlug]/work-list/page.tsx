"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { HardHat, LayoutGrid, ListTree, Package, Users } from "lucide-react";
import WorkListCard from "@/components/admin/WorkListCard";

export default function WorkListPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
          <ListTree className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Work list
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-2">Work List</h1>
        <p className="text-sm text-slate-500">
          (Show all Category of work) with box system &amp; 3 Category (Manpower / Construction /
          Supply). Each category shows only its own works.
        </p>
      </div>

      {/* 1) Show all category of work */}
      <section className="space-y-3 max-w-5xl">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Show all Category of work
        </h2>
        <WorkListCard
          href={`/${companySlug}/crm`}
          title="Show all Category of work"
          note="With box system — site & name-of-work dropdowns for every kind"
          icon={LayoutGrid}
          accent="slate"
        />
      </section>

      {/* 2) Then 3 category — each shows only its works */}
      <section className="space-y-3 max-w-5xl">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          3 Category
        </h2>
        <p className="text-sm text-slate-500">
          Manpower, Construction and Supply each open Register / Progress / Expenditure for{" "}
          <span className="font-semibold text-slate-700">their works only</span>.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <WorkListCard
            href={`/${companySlug}/work-list/manpower`}
            title="Manpower"
            note="Register · Progress · Expenditure — Manpower works only"
            icon={Users}
            accent="blue"
          />
          <WorkListCard
            href={`/${companySlug}/work-list/construction`}
            title="Construction"
            note="Register · Progress · Expenditure — Construction works only"
            icon={HardHat}
            accent="teal"
          />
          <WorkListCard
            href={`/${companySlug}/work-list/supply`}
            title="Supply"
            note="Register · Progress · Expenditure — Supply works only"
            icon={Package}
            accent="amber"
          />
        </div>
      </section>

      <p className="text-xs text-slate-400">
        Bills, purchases and money tools stay under Office work.{" "}
        <Link href={`/${companySlug}/dashboard`} className="font-semibold text-blue-700 hover:underline">
          Back to dashboard
        </Link>
      </p>
    </div>
  );
}
