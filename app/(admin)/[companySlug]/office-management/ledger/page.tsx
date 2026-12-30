"use client";

import React, { useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { CONTROL, DownloadButtons, OfficeHeader, OfficeState, OfficeTable, PeriodFilter, periodLabel } from "@/components/office/OfficeParts";
import { useOfficeData } from "@/components/office/useOfficeData";
import { currentFinancialYear } from "@/lib/financialYear";
import type { OfficePeriod } from "@/lib/officeExpenses";
import type { OfficeColumn } from "@/lib/officeTable";
import { moneyText } from "@/lib/vehicles";
import { loadLedger } from "../actions";

const COLUMNS: OfficeColumn[] = [
  { key: "date", label: "Date", type: "date" },
  { key: "details", label: "Details", width: 36 },
  { key: "reference", label: "Paid through / Ref. No.", width: 22 },
  { key: "due", label: "Due", type: "money" },
  { key: "paid", label: "Paid", type: "money" },
  { key: "balance", label: "Balance", type: "money" },
];

export default function OfficeLedgerPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [employeeId, setEmployeeId] = useState(useSearchParams().get("employee") || "");
  const [period, setPeriod] = useState<OfficePeriod>({ fy: currentFinancialYear(), month: "" });
  const { data, error, loading } = useOfficeData(
    () => loadLedger(companySlug, employeeId, period),
    `${employeeId}|${period.fy}|${period.month}`,
  );
  const person = data?.person;
  const rows = data?.rows || [];
  const totals = { details: "Total", due: data?.due || 0, paid: data?.paid || 0, balance: data?.balance || 0 };

  return (
    <div className="space-y-5">
      <OfficeHeader title="Individual Ledger" note="Salary due, money paid and balance of one office employee." />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-slate-700">
            Employee
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className={`${CONTROL} block mt-1 font-normal`}
            >
              <option value="">Select employee</option>
              {data?.staff.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.employeeCode} - {item.fullName}
                </option>
              ))}
            </select>
          </label>
          <PeriodFilter period={period} onChange={setPeriod} />
        </div>
        {person ? (
          <DownloadButtons
            table={{
              title: `Individual Ledger - ${person.fullName} (${person.employeeCode}) - ${periodLabel(period)}`,
              companyName: data?.companyName || "",
              fileName: `Ledger ${person.employeeCode} ${person.fullName}`,
              columns: COLUMNS,
              rows,
              totals,
            }}
          />
        ) : null}
      </div>

      <OfficeState loading={loading} error={error} ready={Boolean(data)}>
        {person ? (
          <>
            <p className="text-sm text-slate-700">
              {totals.balance > 0 ? (
                <>
                  Still to pay {person.fullName}: <b className="text-red-700">{moneyText(totals.balance)}</b>
                </>
              ) : totals.balance < 0 ? (
                <>
                  Paid extra to {person.fullName} (advance): <b>{moneyText(-totals.balance)}</b>
                </>
              ) : (
                "Nothing left to pay."
              )}
            </p>
            <OfficeTable columns={COLUMNS} rows={rows} empty="No entries in this period." totals={totals} />
          </>
        ) : (
          <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
            {data?.staff.length ? "Choose an employee to see the ledger." : "No office employees found."}
          </div>
        )}
      </OfficeState>
    </div>
  );
}
