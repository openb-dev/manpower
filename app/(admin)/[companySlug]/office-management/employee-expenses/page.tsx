"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DownloadButtons, OfficeHeader, OfficeState, OfficeTable, PeriodFilter, periodLabel } from "@/components/office/OfficeParts";
import { useOfficeData } from "@/components/office/useOfficeData";
import { currentFinancialYear } from "@/lib/financialYear";
import type { OfficePeriod } from "@/lib/officeExpenses";
import { sumOf, type OfficeColumn } from "@/lib/officeTable";
import { loadEmployeeTotals } from "../actions";

const COLUMNS: OfficeColumn[] = [
  { key: "employeeCode", label: "Employee ID", width: 12 },
  { key: "fullName", label: "Name", width: 22 },
  { key: "due", label: "Salary due", type: "money" },
  { key: "salary", label: "Salary paid", type: "money" },
  { key: "advance", label: "Advance", type: "money" },
  { key: "bonus", label: "Bonus", type: "money" },
  { key: "reimbursement", label: "Reimbursement", type: "money" },
  { key: "total", label: "Total paid", type: "money" },
  { key: "balance", label: "Balance to pay", type: "money" },
];

export default function EmployeeExpensesPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [period, setPeriod] = useState<OfficePeriod>({ fy: currentFinancialYear(), month: "" });
  const { data, error, loading } = useOfficeData(
    () => loadEmployeeTotals(companySlug, period),
    `${period.fy}|${period.month}`,
  );
  const rows = data?.rows || [];
  const totals = {
    fullName: "Total",
    ...sumOf(rows, "due", "salary", "advance", "bonus", "reimbursement", "total", "balance"),
  };

  return (
    <div className="space-y-5">
      <OfficeHeader
        title="Total Expenses"
        note="Money paid to each office employee. Balance includes earlier months."
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <PeriodFilter period={period} onChange={setPeriod} />
        </div>
        <DownloadButtons
          table={{
            title: `Total Expenses of Employees - ${periodLabel(period)}`,
            companyName: data?.companyName || "",
            fileName: `Employee Expenses ${periodLabel(period)}`,
            columns: COLUMNS,
            rows,
            totals,
          }}
        />
      </div>
      <OfficeState loading={loading} error={error} ready={Boolean(data)}>
        <OfficeTable
          columns={COLUMNS}
          rows={rows}
          empty="No office employees found."
          totals={totals}
          actions={(row) => (
            <Link
              href={`/${companySlug}/office-management/ledger?employee=${row.id}`}
              className="inline-block px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 font-bold hover:bg-blue-100"
            >
              Ledger
            </Link>
          )}
        />
      </OfficeState>
    </div>
  );
}
