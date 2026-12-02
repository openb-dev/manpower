"use client";

import React from "react";
import Link from "next/link";
import { useParams, useSearchParams, notFound } from "next/navigation";
import {
  Banknote,
  BookUser,
  CalendarCheck,
  Building2,
  CircleDollarSign,
  ShoppingBag,
  UserRound,
  WalletCards,
} from "lucide-react";
import WorkListCard from "@/components/admin/WorkListCard";
import { isFinancialYear, withFinancialYear } from "@/lib/financialYear";
import {
  isWorkListTrack,
  workListExpenditureItems,
  workListTrackLabel,
  type WorkListTrack,
} from "@/lib/workList";

const ICONS = {
  purchase: ShoppingBag,
  attendance: CalendarCheck,
  "labour-payment": Banknote,
  "individual-ledger": BookUser,
  "office-admin": Building2,
  "individual-payment": UserRound,
  "total-expenditure": CircleDollarSign,
} as const;

export default function WorkListExpenditurePage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const companySlug = params?.companySlug as string;
  const trackParam = params?.track as string;
  const fyParam = searchParams?.get("fy");
  const fy = isFinancialYear(fyParam) ? fyParam : null;

  if (!isWorkListTrack(trackParam)) notFound();
  const track = trackParam as WorkListTrack;
  const items = workListExpenditureItems(companySlug, track, fy);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
          <Link
            href={withFinancialYear(`/${companySlug}/work-list`, fy)}
            className="font-semibold text-blue-700 hover:underline"
          >
            Work Index
          </Link>
          <span>/</span>
          <Link
            href={withFinancialYear(`/${companySlug}/work-list/${track}`, fy)}
            className="font-semibold text-blue-700 hover:underline"
          >
            {workListTrackLabel(track)}
          </Link>
          <span>/</span>
          <span className="font-bold text-slate-700">Work Expenditure</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
          <WalletCards className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Work expenditure
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-2">
          Work Expenditure — {workListTrackLabel(track)}
        </h1>
        <p className="text-sm text-slate-500">
          Show {workListTrackLabel(track)} works with box system. 1 Items Purchase · 2 Labour
          Attendance · 3 Labour Payment · 4 Individual Ledger · 5 Office Administration · 6 Individual
          Payment · 7 Total Expenditure.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {items.map((item) => (
          <WorkListCard
            key={item.id}
            href={item.href}
            title={item.label}
            note={item.note}
            icon={ICONS[item.id]}
            accent={item.id === "total-expenditure" ? "amber" : "slate"}
          />
        ))}
      </div>
    </div>
  );
}
