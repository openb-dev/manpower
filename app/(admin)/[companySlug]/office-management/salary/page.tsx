"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import OfficeEntryForm from "@/components/office/OfficeEntryForm";
import { CONTROL, DownloadButtons, IconButton, OfficeHeader, OfficeState, OfficeTable } from "@/components/office/OfficeParts";
import { useOfficeData } from "@/components/office/useOfficeData";
import { OFFICE_PAYMENT_MODES, SALARY_KINDS, todayIso, type OfficeField } from "@/lib/officeExpenses";
import { sumOf, type OfficeColumn, type OfficeRow } from "@/lib/officeTable";
import { isMonthKey, payslipMonthLabel } from "@/lib/payslip";
import { moneyText } from "@/lib/vehicles";
import { loadSalaries, payEmployee, removeSalaryPayment, setSalary } from "../actions";

const SALARY_FIELDS: OfficeField[] = [
  { key: "payable", label: "Salary for the month (₹)", type: "number", required: true },
];

const PAYMENT_FIELDS: OfficeField[] = [
  { key: "kind", label: "Payment for", type: "select", options: SALARY_KINDS, required: true },
  { key: "monthKey", label: "Salary month", type: "month", required: true },
  { key: "payDate", label: "Paid on", type: "date", required: true },
  { key: "amount", label: "Amount (₹)", type: "number", required: true },
  { key: "paymentMode", label: "Paid through", type: "select", options: OFFICE_PAYMENT_MODES },
  { key: "referenceNo", label: "Cheque / UPI / Ref. No." },
  { key: "paidBy", label: "Paid by" },
  { key: "remarks", label: "Remarks", type: "textarea" },
];

const SMALL = "px-2.5 py-1.5 rounded-lg border font-bold whitespace-nowrap";

type Form =
  | { kind: "SALARY"; person: OfficeRow }
  | { kind: "PAYMENT"; person: OfficeRow; payment: OfficeRow | null };

export default function SalaryPaymentPage() {
  const params = useParams();
  const companySlug = params?.companySlug as string;
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [form, setForm] = useState<Form | null>(null);
  const { data, error, loading, reload } = useOfficeData(() => loadSalaries(companySlug, month), month);
  const rows: OfficeRow[] = data?.rows || [];
  const payments: OfficeRow[] = data?.payments || [];

  function openForm(next: Form) {
    setForm(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(values: Record<string, string>) {
    if (!form) return "";
    const result =
      form.kind === "SALARY"
        ? await setSalary(companySlug, form.person.id, { ...values, monthKey: month })
        : await payEmployee(companySlug, form.payment?.id || null, form.person.id, values);
    if (result.error) return result.error;
    setForm(null);
    await reload();
    return "";
  }

  async function remove(row: OfficeRow) {
    if (!confirm(`Delete this payment of ${moneyText(row.amount)} to ${row.fullName}?`)) return;
    try {
      const result = await removeSalaryPayment(companySlug, row.id);
      if (result.error) return alert(result.error);
    } catch {
      return alert("Could not connect. Please check your internet and try again.");
    }
    await reload();
  }

  const columns: OfficeColumn[] = [
    { key: "employeeCode", label: "Employee ID", width: 12 },
    { key: "fullName", label: "Name", width: 20 },
    { key: "designation", label: "Designation" },
    { key: "bank", label: "Bank A/c / IFSC", width: 20 },
    { key: "days", label: "Days", type: "number", width: 7 },
    {
      key: "suggested",
      label: "As per attendance / payslip",
      type: "money",
      cell: (row) =>
        row.suggested === null ? (
          "—"
        ) : (
          <>
            {moneyText(row.suggested)}
            <span className="block text-[11px] text-slate-500">{row.suggestedFrom}</span>
          </>
        ),
    },
    {
      key: "payable",
      label: "Salary",
      type: "money",
      cell: (row) =>
        row.payable === null ? <span className="font-bold text-amber-700">Not set</span> : moneyText(row.payable),
    },
    { key: "paid", label: "Paid", type: "money" },
    {
      key: "balance",
      label: "Balance",
      type: "money",
      cell: (row) =>
        row.balance === null ? (
          "—"
        ) : (
          <b className={row.balance > 0 ? "text-red-700" : ""}>
            {row.balance < 0 ? `${moneyText(-row.balance)} extra` : moneyText(row.balance)}
          </b>
        ),
    },
    { key: "extra", label: "Bonus / Reimb.", type: "money" },
  ];

  const paymentColumns: OfficeColumn[] = [
    { key: "payDate", label: "Paid on", type: "date" },
    { key: "employeeCode", label: "Employee ID" },
    { key: "fullName", label: "Name" },
    { key: "kind", label: "Payment for" },
    { key: "amount", label: "Amount", type: "money" },
    { key: "paymentMode", label: "Paid through" },
    { key: "referenceNo", label: "Ref. No." },
    { key: "paidBy", label: "Paid by" },
    { key: "remarks", label: "Remarks" },
  ];

  const totals = { fullName: "Total", ...sumOf(rows, "payable", "paid", "balance", "extra") };

  return (
    <div className="space-y-5">
      <OfficeHeader title="Salary Payment" note="Set each office employee's salary for the month, then enter what is paid." />

      {form ? (
        <OfficeEntryForm
          key={`${form.kind}-${form.person.id}-${form.kind === "PAYMENT" ? form.payment?.id || "new" : month}`}
          title={
            form.kind === "SALARY"
              ? `Salary of ${form.person.fullName} for ${payslipMonthLabel(month)}`
              : `${form.payment ? "Edit payment" : "Payment"} to ${form.person.fullName}`
          }
          note={
            form.kind === "SALARY"
              ? form.person.suggested === null
                ? "No payslip or attendance found for this month. Please write the salary."
                : `As per ${String(form.person.suggestedFrom).toLowerCase()}: ${moneyText(form.person.suggested)}. Change it if needed.`
              : "An advance is adjusted against the salary of the month you choose."
          }
          fields={form.kind === "SALARY" ? SALARY_FIELDS : PAYMENT_FIELDS}
          initial={
            form.kind === "SALARY"
              ? { payable: form.person.payable ?? form.person.suggested }
              : form.payment || {
                  kind: "Salary",
                  monthKey: month,
                  payDate: todayIso(),
                  amount: form.person.balance > 0 ? form.person.balance : "",
                }
          }
          onSave={save}
          onCancel={() => setForm(null)}
        />
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="text-xs font-bold text-slate-700">
          Salary month
          <input
            type="month"
            value={month}
            onChange={(e) => {
              if (!isMonthKey(e.target.value)) return;
              setMonth(e.target.value);
              setForm(null);
            }}
            className={`${CONTROL} block mt-1 font-normal`}
          />
        </label>
        <DownloadButtons
          table={{
            title: `Salary Payment - ${payslipMonthLabel(month)}`,
            companyName: data?.companyName || "",
            fileName: `Office Salary ${month}`,
            columns,
            rows,
            totals,
          }}
        />
      </div>

      <OfficeState loading={loading} error={error} ready={Boolean(data)}>
        <OfficeTable
          columns={columns}
          rows={rows}
          empty="No office employees found. Choose Office Employee as the category when making an employee."
          totals={totals}
          actions={(row) => (
            <span className="inline-flex gap-1.5">
              <button
                type="button"
                onClick={() => openForm({ kind: "SALARY", person: row })}
                className={`${SMALL} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
              >
                {row.payable === null ? "Set salary" : "Edit salary"}
              </button>
              <button
                type="button"
                onClick={() => openForm({ kind: "PAYMENT", person: row, payment: null })}
                className={`${SMALL} border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100`}
              >
                Pay
              </button>
              <Link
                href={`/${companySlug}/office-management/ledger?employee=${row.id}`}
                className={`${SMALL} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
              >
                Ledger
              </Link>
            </span>
          )}
        />
        <section className="space-y-2">
          <h2 className="text-base font-bold text-slate-900">Payments for {payslipMonthLabel(month)}</h2>
          <OfficeTable
            columns={paymentColumns}
            rows={payments}
            empty="No payments entered for this month."
            totals={{ payDate: "Total", ...sumOf(payments, "amount") }}
            actions={(row) => (
              <span className="inline-flex gap-1">
                <IconButton
                  label="Edit"
                  onClick={() =>
                    openForm({
                      kind: "PAYMENT",
                      person: { id: row.employeeId, fullName: row.fullName },
                      payment: row,
                    })
                  }
                >
                  <Pencil className="h-4 w-4" aria-hidden />
                </IconButton>
                <IconButton label="Delete" danger onClick={() => void remove(row)}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </IconButton>
              </span>
            )}
          />
        </section>
      </OfficeState>
    </div>
  );
}
