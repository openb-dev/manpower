"use client";

import React, { useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import OfficeEntryForm from "@/components/office/OfficeEntryForm";
import {
  CONTROL,
  DownloadButtons,
  IconButton,
  OfficeHeader,
  OfficeState,
  OfficeTable,
  PRIMARY,
  PeriodFilter,
  periodLabel,
} from "@/components/office/OfficeParts";
import { useOfficeData } from "@/components/office/useOfficeData";
import { formatDateDmy } from "@/lib/applicantFormFields";
import { currentFinancialYear } from "@/lib/financialYear";
import {
  EXPENSE_BOOKS,
  EXPENSE_HEADS,
  EXPENSE_PAYMENT_FIELDS,
  expenseHeadFromSlug,
  todayIso,
  type ExpenseHead,
  type OfficePeriod,
} from "@/lib/officeExpenses";
import { sumOf, type OfficeColumn, type OfficeRow } from "@/lib/officeTable";
import { moneyText } from "@/lib/vehicles";
import { loadExpenseBook, removeExpenseEntry, saveExpenseEntry } from "../../actions";

type Values = Record<string, string>;

const STATUS_STYLE: Record<string, string> = {
  Paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Part paid": "bg-amber-50 text-amber-800 border-amber-200",
  "Not paid": "bg-red-50 text-red-800 border-red-200",
};

function nextMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}

function derive(values: Values, changed: string): Values {
  const next = { ...values };
  if (changed === "quantity" || changed === "rate") {
    const amount = Number(next.quantity) * Number(next.rate);
    if (amount > 0) next.amount = amount.toFixed(2);
  }
  if ((changed === "readingFrom" || changed === "readingTo") && next.readingFrom && next.readingTo) {
    const units = Number(next.readingTo) - Number(next.readingFrom);
    next.quantity = units >= 0 ? String(Math.round(units * 100) / 100) : "";
  }
  if (changed === "payStatus" && next.payStatus !== "Not paid" && !next.paidOn) next.paidOn = todayIso();
  return next;
}

function hidden(key: string, values: Values) {
  if (key === "paidAmount") return values.payStatus !== "Part paid";
  return ["paidOn", "paymentMode", "referenceNo", "paidBy"].includes(key) && values.payStatus === "Not paid";
}

export default function ExpenseBookPage() {
  const params = useParams();
  const head = expenseHeadFromSlug(params?.book);
  if (!head) notFound();
  return <ExpenseBookView key={head} head={head} companySlug={params?.companySlug as string} />;
}

function ExpenseBookView({ head, companySlug }: { head: ExpenseHead; companySlug: string }) {
  const book = EXPENSE_BOOKS[head];
  const [period, setPeriod] = useState<OfficePeriod>({ fy: currentFinancialYear(), month: "" });
  const [dueOnly, setDueOnly] = useState(false);
  /** `row` is the entry being edited; `from` is the entry copied for next month. */
  const [form, setForm] = useState<{ row: OfficeRow | null; from: OfficeRow | null } | null>(null);
  const { data, error, loading, reload } = useOfficeData(
    () => loadExpenseBook(companySlug, head, period),
    `${period.fy}|${period.month}`,
  );
  const allRows: OfficeRow[] = (data?.rows || []).map((row) => ({
    ...row,
    paidThrough: [row.paymentMode, row.referenceNo, row.paidBy && `by ${row.paidBy}`].filter(Boolean).join(" / "),
  }));
  const rows = dueOnly ? allRows.filter((row) => row.balance > 0) : allRows;

  function openForm(next: { row: OfficeRow | null; from: OfficeRow | null }) {
    setForm(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initialValues(): Record<string, unknown> {
    if (form?.row) return form.row;
    const today = todayIso();
    const start: Record<string, unknown> = {
      expenseDate: today,
      billMonth: today.slice(0, 7),
      payStatus: "Paid",
      paidOn: today,
    };
    const from = form?.from;
    if (!from) return start;
    for (const key of book.repeat || []) start[key] = from[key];
    return { ...start, billMonth: nextMonth(from.billMonth), readingFrom: from.readingTo };
  }

  async function save(values: Values) {
    const result = await saveExpenseEntry(companySlug, head, form?.row?.id || null, values);
    if (result.error) return result.error;
    setForm(null);
    await reload();
    return "";
  }

  async function remove(row: OfficeRow) {
    if (!confirm(`Delete this entry of ${moneyText(row.amount)}?`)) return;
    try {
      const result = await removeExpenseEntry(companySlug, head, row.id);
      if (result.error) return alert(result.error);
    } catch {
      return alert("Could not connect. Please check your internet and try again.");
    }
    await reload();
  }

  const columns: OfficeColumn[] = [
    ...book.fields.map((field): OfficeColumn => {
      if (field.key === "dueDate") {
        return {
          key: field.key,
          label: field.label,
          type: "date",
          cell: (row) =>
            !row.dueDate ? (
              "—"
            ) : row.balance > 0 && row.dueDate < todayIso() ? (
              <b className="text-red-700">{formatDateDmy(row.dueDate)} (late)</b>
            ) : (
              formatDateDmy(row.dueDate)
            ),
        };
      }
      const type = field.key === "rate" ? "money" : field.type;
      return {
        key: field.key,
        label: field.label.replace(" (₹)", ""),
        type: type === "date" || type === "month" || type === "number" || type === "money" ? type : undefined,
      };
    }),
    { key: "amount", label: "Bill amount", type: "money" },
    {
      key: "payStatus",
      label: "Payment",
      cell: (row) => (
        <span className={`inline-block px-2 py-0.5 rounded border font-bold whitespace-nowrap ${STATUS_STYLE[row.payStatus]}`}>
          {row.payStatus}
        </span>
      ),
    },
    { key: "paidAmount", label: "Paid", type: "money" },
    { key: "balance", label: "Balance", type: "money" },
    { key: "paidOn", label: "Paid on", type: "date" },
    { key: "paidThrough", label: "Paid through" },
    { key: "remarks", label: "Remarks" },
  ];
  const totals = { [columns[0].key]: "Total", ...sumOf(rows, "amount", "paidAmount", "balance") };

  return (
    <div className="space-y-5">
      <OfficeHeader title={book.title} note={book.note}>
        {form ? null : (
          <button type="button" onClick={() => openForm({ row: null, from: null })} className={PRIMARY}>
            <Plus className="h-4 w-4" aria-hidden />
            Add {book.repeat ? "bill" : "expense"}
          </button>
        )}
      </OfficeHeader>

      <nav aria-label="Office expenses" className="flex flex-wrap gap-1 border-b border-slate-300">
        {EXPENSE_HEADS.map((item) => (
          <Link
            key={item}
            href={`/${companySlug}/office-management/expenses/${EXPENSE_BOOKS[item].slug}`}
            aria-current={item === head ? "page" : undefined}
            className={`inline-flex items-center px-4 py-2 min-h-10 text-sm font-bold whitespace-nowrap border-b-2 -mb-px transition ${
              item === head
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
            }`}
          >
            {EXPENSE_BOOKS[item].short}
          </Link>
        ))}
      </nav>

      {form ? (
        <OfficeEntryForm
          key={form.row?.id || `new-${form.from?.id || ""}`}
          title={`${form.row ? "Edit" : "Add"} ${book.short.toLowerCase()} ${book.repeat ? "bill" : "expense"}`}
          note={form.from ? "Copied from the earlier bill. Please check the dates and amount." : undefined}
          fields={[...book.fields, ...EXPENSE_PAYMENT_FIELDS]}
          initial={initialValues()}
          derive={derive}
          hidden={hidden}
          onSave={save}
          onCancel={() => setForm(null)}
        />
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <PeriodFilter period={period} onChange={setPeriod} />
          <label className="text-xs font-bold text-slate-700">
            Show
            <select
              value={dueOnly ? "DUE" : "ALL"}
              onChange={(e) => setDueOnly(e.target.value === "DUE")}
              className={`${CONTROL} block mt-1 font-normal`}
            >
              <option value="ALL">All entries</option>
              <option value="DUE">Payment pending</option>
            </select>
          </label>
        </div>
        <DownloadButtons
          table={{
            title: `${book.title} - ${periodLabel(period)}${dueOnly ? " - Payment pending" : ""}`,
            companyName: data?.companyName || "",
            fileName: `${book.short} Expenses ${periodLabel(period)}`,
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
          empty={dueOnly ? "No pending payments in this period." : "No entries in this period."}
          totals={totals}
          actions={(row) => (
            <span className="inline-flex gap-1">
              {book.repeat ? (
                <IconButton label="Copy for next month" onClick={() => openForm({ row: null, from: row })}>
                  <Copy className="h-4 w-4" aria-hidden />
                </IconButton>
              ) : null}
              <IconButton label="Edit" onClick={() => openForm({ row, from: null })}>
                <Pencil className="h-4 w-4" aria-hidden />
              </IconButton>
              <IconButton label="Delete" danger onClick={() => void remove(row)}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </IconButton>
            </span>
          )}
        />
      </OfficeState>
    </div>
  );
}
