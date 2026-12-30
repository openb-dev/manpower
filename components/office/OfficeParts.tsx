"use client";

import React, { useState } from "react";
import { Download } from "lucide-react";
import { financialYearOptions, monthKeysInFinancialYear, isFinancialYear } from "@/lib/financialYear";
import type { OfficePeriod } from "@/lib/officeExpenses";
import {
  downloadOfficeExcel,
  downloadOfficePdf,
  isNumeric,
  plainText,
  type OfficeColumn,
  type OfficeRow,
  type OfficeTableData,
} from "@/lib/officeTable";
import { payslipMonthLabel } from "@/lib/payslip";
import { moneyText } from "@/lib/vehicles";

export const CONTROL = "px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-10";
export const PRIMARY =
  "inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-10 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-bold rounded-lg";
const CELL = "border border-slate-300 p-2";
/** Keeps the action buttons in view when a wide table is scrolled sideways. */
const PINNED = "md:sticky md:right-0 md:shadow-[-1px_0_0_#cbd5e1]";

export function OfficeHeader({ title, note, children }: { title: string; note: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500">{note}</p>
      </div>
      {children}
    </div>
  );
}

export function PeriodFilter({ period, onChange }: { period: OfficePeriod; onChange: (next: OfficePeriod) => void }) {
  return (
    <>
      <label className="text-xs font-bold text-slate-700">
        Year
        <select
          value={period.fy}
          onChange={(e) => onChange({ fy: e.target.value, month: "" })}
          className={`${CONTROL} block mt-1 font-normal`}
        >
          <option value="">All years</option>
          {financialYearOptions().map((fy) => (
            <option key={fy} value={fy}>
              {fy}
            </option>
          ))}
        </select>
      </label>
      {isFinancialYear(period.fy) ? (
        <label className="text-xs font-bold text-slate-700">
          Month
          <select
            value={period.month}
            onChange={(e) => onChange({ ...period, month: e.target.value })}
            className={`${CONTROL} block mt-1 font-normal`}
          >
            <option value="">All months</option>
            {monthKeysInFinancialYear(period.fy).map((month) => (
              <option key={month} value={month}>
                {payslipMonthLabel(month)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </>
  );
}

export function periodLabel(period: OfficePeriod) {
  if (period.month) return payslipMonthLabel(period.month);
  return period.fy ? `Year ${period.fy}` : "All years";
}

export function DownloadButtons({ table }: { table: OfficeTableData }) {
  const [busy, setBusy] = useState(false);
  async function run(download: (data: OfficeTableData) => Promise<void>) {
    setBusy(true);
    try {
      await download(table);
    } catch (error) {
      console.error("[office download]", error);
      alert("The file could not be made. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex gap-2">
      {(
        [
          ["Excel", downloadOfficeExcel],
          ["PDF", downloadOfficePdf],
        ] as const
      ).map(([label, download]) => (
        <button
          key={label}
          type="button"
          disabled={busy || !table.rows.length}
          onClick={() => void run(download)}
          className={`${CONTROL} inline-flex items-center gap-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50`}
        >
          <Download className="h-4 w-4" aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );
}

function screenValue(column: OfficeColumn, value: unknown) {
  if (column.type === "money" && typeof value === "number") return moneyText(value);
  return plainText(column, value) || "—";
}

export function OfficeTable({
  columns,
  rows,
  empty,
  totals,
  actions,
}: {
  columns: OfficeColumn[];
  rows: OfficeRow[];
  empty: string;
  totals?: OfficeRow;
  actions?: (row: OfficeRow) => React.ReactNode;
}) {
  const align = (column: OfficeColumn) =>
    isNumeric(column) ? "text-right whitespace-nowrap tabular-nums" : column.type ? "whitespace-nowrap" : "";
  return (
    <div className="overflow-x-auto border border-slate-300 bg-white rounded-xl shadow-sm">
      <table className="w-full text-left text-xs text-slate-800 border-collapse">
        <thead>
          <tr className="bg-slate-100">
            <th className={CELL}>Sl.</th>
            {columns.map((column) => (
              <th key={column.key} className={`${CELL} whitespace-nowrap ${isNumeric(column) ? "text-right" : ""}`}>
                {column.label}
              </th>
            ))}
            {actions ? <th className={`${CELL} ${PINNED} bg-slate-100`}>Action</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + (actions ? 2 : 1)} className={`${CELL} py-8 text-center text-slate-500`}>
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={row.id} className="hover:bg-blue-50/40 align-top">
                <td className={CELL}>{index + 1}</td>
                {columns.map((column) => (
                  <td key={column.key} className={`${CELL} ${align(column)}`}>
                    {column.cell ? column.cell(row) : screenValue(column, row[column.key])}
                  </td>
                ))}
                {actions ? <td className={`${CELL} ${PINNED} bg-white`}>{actions(row)}</td> : null}
              </tr>
            ))
          )}
        </tbody>
        {totals && rows.length ? (
          <tfoot>
            <tr className="bg-slate-50 font-bold">
              <td className={CELL} />
              {columns.map((column) => (
                <td key={column.key} className={`${CELL} ${align(column)}`}>
                  {totals[column.key] === undefined ? "" : screenValue(column, totals[column.key])}
                </td>
              ))}
              {actions ? <td className={`${CELL} ${PINNED} bg-slate-50`} /> : null}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

export function IconButton({
  label,
  danger,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`p-2 rounded ${danger ? "text-rose-600 hover:bg-rose-50" : "text-blue-700 hover:bg-blue-50"}`}
    >
      {children}
    </button>
  );
}

/** Loading and error boxes; the content shows once data is there and stays while it refreshes. */
export function OfficeState({ loading, error, ready, children }: { loading: boolean; error: string; ready: boolean; children: React.ReactNode }) {
  if (error) return <div className="p-6 text-red-700 bg-red-50 border border-red-200 rounded-xl">{error}</div>;
  if (!ready) {
    return <div className="p-10 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">Loading...</div>;
  }
  return (
    <div aria-busy={loading} className={`space-y-5 transition-opacity ${loading ? "opacity-50" : ""}`}>
      {children}
    </div>
  );
}
