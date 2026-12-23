"use client";

import React from "react";
import { payslipFigures, type PayslipDraft } from "@/lib/payslip";

const FIELD =
  "w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500";
const HEADING = "text-xs font-extrabold uppercase tracking-wide text-indigo-700";

const DETAILS: [keyof PayslipDraft, string][] = [
  ["employeeName", "Employee name"],
  ["designation", "Designation"],
  ["joiningDate", "Date of joining"],
  ["category", "Category"],
  ["uan", "UAN No."],
  ["esicNo", "ESIC No."],
  ["bank", "Bank"],
  ["accountNo", "Account No."],
];

/** Digits and one decimal point only. */
function numeric(value: string) {
  const [whole, ...rest] = value.replace(/[^\d.]/g, "").split(".");
  return rest.length ? `${whole}.${rest.join("")}` : whole;
}

export default function PayslipForm({
  draft,
  onChange,
}: {
  draft: PayslipDraft;
  onChange: (draft: PayslipDraft) => void;
}) {
  const figures = payslipFigures(draft);
  const set = (changes: Partial<PayslipDraft>) => onChange({ ...draft, ...changes });

  /** `clears` empties the other way of entering the same amount, so the latest entry wins. */
  function number(
    key: keyof PayslipDraft,
    label: string,
    options: { placeholder?: string; value?: string; clears?: Partial<PayslipDraft> } = {},
  ) {
    return (
      <label className="block text-xs font-bold text-slate-700">
        {label}
        <input
          inputMode="decimal"
          value={options.value ?? draft[key]}
          placeholder={options.placeholder ?? "0"}
          onChange={(e) => set({ ...options.clears, [key]: numeric(e.target.value) })}
          className={`${FIELD} mt-1 font-mono font-normal`}
        />
      </label>
    );
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h3 className={HEADING}>Earnings</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {number("basic", "Basic salary (₹)", { placeholder: String(figures.autoBasic) })}
          {number("days", "Days")}
          {number("perDay", "Per day wages (₹)", {
            value: draft.basic.trim() ? figures.perDay.toFixed(2) : draft.perDay,
            clears: { basic: "" },
          })}
          {number("hraPercent", "HRA % of basic", { clears: { hra: "" } })}
          {number("hra", "HRA (₹)", { placeholder: String(figures.autoHra), clears: { hraPercent: "" } })}
          {number("bonus", "Bonus (₹)")}
          {number("washing", "Uniform & washing (₹)")}
          {number("conveyance", "Conveyance (₹)")}
          {number("medical", "Medical (₹)")}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className={HEADING}>Deductions</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {number("epfPercent", "EPF %", { clears: { epf: "" } })}
          {number("epf", "EPF (₹)", { placeholder: String(figures.auto.epf) })}
          <p className="self-end pb-2 text-[11px] text-slate-500">On basic, up to ₹15,000.</p>
          {number("esicPercent", "ESIC %", { clears: { esic: "" } })}
          {number("esic", "ESIC (₹)", { placeholder: String(figures.auto.esic) })}
          {number("ptax", "P.Tax (₹)", { placeholder: String(figures.auto.ptax) })}
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-center">
        {[
          ["Total earnings", figures.totalEarnings],
          ["Total deductions", figures.totalDeductions],
          ["Net pay", figures.net],
        ].map(([label, value]) => (
          <div key={label}>
            <div className="text-[11px] font-bold uppercase text-slate-500">{label}</div>
            <div className="font-mono text-lg font-bold text-slate-900">₹{Number(value).toFixed(2)}</div>
          </div>
        ))}
      </section>

      <details className="rounded-xl border border-slate-200 p-3">
        <summary className={`${HEADING} cursor-pointer`}>Employee details (filled from record)</summary>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DETAILS.map(([key, label]) => (
            <label key={key} className="block text-xs font-bold text-slate-700">
              {label}
              <input value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} className={`${FIELD} mt-1 font-normal`} />
            </label>
          ))}
        </div>
      </details>

      <label className="block text-xs font-bold text-slate-700">
        Job location
        <textarea
          rows={3}
          value={draft.jobLocation}
          onChange={(e) => set({ jobLocation: e.target.value })}
          className={`${FIELD} mt-1 font-normal`}
        />
      </label>
    </div>
  );
}
