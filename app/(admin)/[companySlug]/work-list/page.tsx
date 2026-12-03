"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, HardHat, LayoutGrid, ListTree, Package, Users } from "lucide-react";
import WorkListCard from "@/components/admin/WorkListCard";
import {
  currentFinancialYear,
  financialYearLabel,
  financialYearOptions,
  financialYearRangeLabel,
  isFinancialYear,
  withFinancialYear,
  workIndexFyStorageKey,
  type FinancialYear,
} from "@/lib/financialYear";

export default function WorkListPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const companySlug = params?.companySlug as string;

  const fyFromUrl = searchParams?.get("fy");
  const [financialYear, setFinancialYear] = useState<FinancialYear | null>(null);
  const [ready, setReady] = useState(false);

  const fyOptions = useMemo(() => financialYearOptions(currentFinancialYear(), 5, 1), []);

  useEffect(() => {
    if (isFinancialYear(fyFromUrl)) {
      setFinancialYear(fyFromUrl);
      try {
        sessionStorage.setItem(workIndexFyStorageKey(companySlug), fyFromUrl);
      } catch {
        /* ignore */
      }
      setReady(true);
      return;
    }
    try {
      const stored = sessionStorage.getItem(workIndexFyStorageKey(companySlug));
      if (isFinancialYear(stored)) {
        setFinancialYear(stored);
        router.replace(`/${companySlug}/work-list?fy=${encodeURIComponent(stored)}`);
        setReady(true);
        return;
      }
    } catch {
      /* ignore */
    }
    setFinancialYear(null);
    setReady(true);
  }, [companySlug, fyFromUrl, router]);

  function selectYear(fy: FinancialYear) {
    setFinancialYear(fy);
    try {
      sessionStorage.setItem(workIndexFyStorageKey(companySlug), fy);
    } catch {
      /* ignore */
    }
    router.replace(`/${companySlug}/work-list?fy=${encodeURIComponent(fy)}`);
  }

  function changeYear() {
    setFinancialYear(null);
    try {
      sessionStorage.removeItem(workIndexFyStorageKey(companySlug));
    } catch {
      /* ignore */
    }
    router.replace(`/${companySlug}/work-list`);
  }

  if (!ready) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 shadow-sm">
        Opening Work Index…
      </div>
    );
  }

  if (!financialYear) {
    return (
      <div className="space-y-8 max-w-3xl">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
            <ListTree className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Work Index
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">Select financial year</h1>
          <p className="text-sm text-slate-500 mt-1">
            Choose the financial year first (1 April – 31 March). Then open the work categories,
            register, progress and expenditure for that year.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-slate-800">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <CalendarRange className="h-5 w-5" strokeWidth={1.75} aria-hidden />
            </span>
            <div>
              <div className="text-sm font-bold">Financial year</div>
              <div className="text-xs text-slate-500">Office year used for Work Index</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {fyOptions.map((fy) => {
              const isCurrent = fy === currentFinancialYear();
              return (
                <button
                  key={fy}
                  type="button"
                  onClick={() => selectYear(fy)}
                  className="text-left rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-indigo-50 hover:border-indigo-300 px-4 py-3 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{financialYearLabel(fy)}</span>
                    {isCurrent ? (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                        Current
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{financialYearRangeLabel(fy)}</div>
                </button>
              );
            })}
          </div>
        </section>

        <p className="text-xs text-slate-400">
          <Link href={`/${companySlug}/dashboard`} className="font-semibold text-blue-700 hover:underline">
            Back to dashboard
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-extrabold tracking-wider bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
          <ListTree className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Work Index
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-2">Work Index</h1>
        <p className="text-sm text-slate-500">
          (Show all Category of work) with box system &amp; 3 Category (Manpower / Construction /
          Supply). Each category shows only its own works.
        </p>
        <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs">
          <CalendarRange className="h-3.5 w-3.5 text-indigo-700" strokeWidth={2} aria-hidden />
          <span className="font-bold text-indigo-900">{financialYearLabel(financialYear)}</span>
          <span className="text-indigo-700/80">{financialYearRangeLabel(financialYear)}</span>
          <button
            type="button"
            onClick={changeYear}
            className="ml-1 font-bold text-indigo-700 hover:underline"
          >
            Change year
          </button>
        </div>
      </div>

      {/* 1) Show all category of work */}
      <section className="space-y-3 max-w-5xl">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Show all Category of work
        </h2>
        <WorkListCard
          href={withFinancialYear(`/${companySlug}/crm`, financialYear)}
          title="Show all Category of work"
          note="Add new Work Register entries here — site & name-of-work for every kind"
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
            href={withFinancialYear(`/${companySlug}/work-list/manpower`, financialYear)}
            title="Manpower"
            note="Register · Progress · Expenditure — Manpower works only"
            icon={Users}
            accent="blue"
          />
          <WorkListCard
            href={withFinancialYear(`/${companySlug}/work-list/construction`, financialYear)}
            title="Construction"
            note="Register · Progress · Expenditure — Construction works only"
            icon={HardHat}
            accent="teal"
          />
          <WorkListCard
            href={withFinancialYear(`/${companySlug}/work-list/supply`, financialYear)}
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
