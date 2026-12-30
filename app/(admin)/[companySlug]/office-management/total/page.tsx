"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { CONTROL, DownloadButtons, OfficeHeader, OfficeState, OfficeTable } from "@/components/office/OfficeParts";
import { useOfficeData } from "@/components/office/useOfficeData";
import { currentFinancialYear, financialYearOptions } from "@/lib/financialYear";
import { TOTAL_COLUMNS } from "@/lib/officeExpenses";
import { sumOf, type OfficeColumn } from "@/lib/officeTable";
import { moneyText } from "@/lib/vehicles";
import { loadTotalExpedition } from "../actions";

const COLUMNS: OfficeColumn[] = [
  { key: "monthKey", label: "Month", type: "month", width: 16 },
  ...TOTAL_COLUMNS.map(({ key, label }): OfficeColumn => ({ key, label, type: "money" })),
  { key: "total", label: "Total", type: "money", cell: (row) => <b>{moneyText(row.total)}</b> },
  { key: "unpaid", label: "Bills not paid yet", type: "money" },
];

export default function TotalExpeditionPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [fy, setFy] = useState(currentFinancialYear());
  const { data, error, loading } = useOfficeData(() => loadTotalExpedition(companySlug, fy), fy);
  const rows = data?.rows || [];
  const totals = { monthKey: "Total", ...sumOf(rows, ...TOTAL_COLUMNS.map((column) => column.key), "total", "unpaid") };

  return (
    <div className="space-y-5">
      <OfficeHeader title="Total Expedition" note="Month-wise total of all Office Management expenses." />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="text-xs font-bold text-slate-700">
          Year
          <select value={fy} onChange={(e) => setFy(e.target.value)} className={`${CONTROL} block mt-1 font-normal`}>
            {financialYearOptions().map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <DownloadButtons
          table={{
            title: `Total Expedition - Year ${fy}`,
            companyName: data?.companyName || "",
            fileName: `Total Expedition ${fy}`,
            columns: COLUMNS,
            rows,
            totals,
          }}
        />
      </div>
      <OfficeState loading={loading} error={error} ready={Boolean(data)}>
        <OfficeTable columns={COLUMNS} rows={rows} empty="No expenses found." totals={totals} />
        <p className="text-sm text-slate-600">
          Employees are counted on the day money is paid. Bills are counted on the bill date, even if they are not paid
          yet. Vehicles are fuel and services.
        </p>
      </OfficeState>
    </div>
  );
}
