import { financialYearStartYear, isFinancialYear } from "@/lib/financialYear";
import { isMonthKey } from "@/lib/payslip";

/* ---------- period filter ---------- */

/** Empty `fy` means all years. `month` (YYYY-MM) narrows it to one month. */
export type OfficePeriod = { fy: string; month: string };

export function monthRange(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return { from: `${monthKey}-01`, to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) };
}

export function periodRange(period: Partial<OfficePeriod> | null | undefined): { from: string; to: string } | null {
  if (period?.month && isMonthKey(period.month)) return monthRange(period.month);
  if (!isFinancialYear(period?.fy)) return null;
  const start = financialYearStartYear(period.fy);
  return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
}

export function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/* ---------- form fields ---------- */

export type OfficeField = {
  key: string;
  label: string;
  type?: "text" | "date" | "month" | "number" | "select" | "textarea";
  required?: boolean;
  options?: readonly string[];
  placeholder?: string;
};

export const OFFICE_PAYMENT_MODES = ["Cash", "UPI", "Online", "Cheque", "Card"] as const;

/* ---------- salary ---------- */

export const SALARY_KINDS = ["Salary", "Advance", "Bonus", "Reimbursement"] as const;

/** Bonus and reimbursement are extra money, so they do not reduce the salary still to be paid. */
export function countsAgainstSalary(kind: string) {
  return kind === "Salary" || kind === "Advance";
}

/* ---------- office expense books ---------- */

export const EXPENSE_HEADS = ["STATIONERY", "ELECTRICITY", "INTERNET", "OFFICE", "RENT"] as const;
export type ExpenseHead = (typeof EXPENSE_HEADS)[number];

export const PAY_STATUSES = ["Paid", "Part paid", "Not paid"] as const;

export function payStatusOf(amount: number, paid: number): (typeof PAY_STATUSES)[number] {
  if (paid <= 0) return "Not paid";
  return paid < amount ? "Part paid" : "Paid";
}

type ExpenseBook = {
  slug: string;
  title: string;
  /** Short name used in the total table. */
  short: string;
  note: string;
  /** Monthly bills can be copied to the next month. These are the details that stay the same. */
  repeat?: string[];
  /** Details of the bill. Amount and payment fields are the same for every book. */
  fields: OfficeField[];
};

export const EXPENSE_BOOKS: Record<ExpenseHead, ExpenseBook> = {
  STATIONERY: {
    slug: "stationery",
    title: "Office Stationery / Others Expenses",
    short: "Stationery",
    note: "Stationery, printing, courier and other small purchases for the office.",
    fields: [
      { key: "expenseDate", label: "Date", type: "date", required: true },
      {
        key: "category",
        label: "Category",
        type: "select",
        required: true,
        options: ["Stationery", "Printing / Xerox", "Courier / Post", "Computer / Printer items", "Other"],
      },
      { key: "particulars", label: "Item", required: true, placeholder: "A4 paper" },
      { key: "partyName", label: "Shop" },
      { key: "billNo", label: "Bill No." },
      { key: "quantity", label: "Quantity", type: "number" },
      { key: "unit", label: "Unit", placeholder: "Packet" },
      { key: "rate", label: "Rate (₹)", type: "number" },
    ],
  },
  ELECTRICITY: {
    slug: "electricity",
    title: "Electricity Payment Details",
    short: "Electricity",
    note: "Electricity bills with meter reading, due date and payment.",
    repeat: ["partyName", "accountNo"],
    fields: [
      { key: "billMonth", label: "Bill month", type: "month", required: true },
      { key: "expenseDate", label: "Bill date", type: "date", required: true },
      { key: "partyName", label: "Electricity company", required: true, placeholder: "WBSEDCL" },
      { key: "accountNo", label: "Consumer No." },
      { key: "billNo", label: "Bill No." },
      { key: "readingFrom", label: "Previous reading", type: "number" },
      { key: "readingTo", label: "Present reading", type: "number" },
      { key: "quantity", label: "Units used", type: "number" },
      { key: "dueDate", label: "Due date", type: "date" },
    ],
  },
  INTERNET: {
    slug: "internet",
    title: "Internet Payment Details",
    short: "Internet",
    note: "Internet bills with connection number, plan, due date and payment.",
    repeat: ["partyName", "accountNo", "particulars", "amount"],
    fields: [
      { key: "billMonth", label: "Bill month", type: "month", required: true },
      { key: "expenseDate", label: "Bill date", type: "date", required: true },
      { key: "partyName", label: "Internet company", required: true },
      { key: "accountNo", label: "Connection No." },
      { key: "particulars", label: "Plan", placeholder: "100 Mbps" },
      { key: "billNo", label: "Bill No." },
      { key: "dueDate", label: "Due date", type: "date" },
    ],
  },
  OFFICE: {
    slug: "office",
    title: "Office & others Expenses",
    short: "Office",
    note: "Repairs, cleaning, refreshments, travel and other office costs.",
    fields: [
      { key: "expenseDate", label: "Date", type: "date", required: true },
      {
        key: "category",
        label: "Category",
        type: "select",
        required: true,
        options: [
          "Repair / Maintenance",
          "Cleaning",
          "Tea / Refreshment",
          "Furniture / Equipment",
          "Travel / Conveyance",
          "Phone / Recharge",
          "Professional fees",
          "Other",
        ],
      },
      { key: "particulars", label: "Details", required: true },
      { key: "partyName", label: "Paid to" },
      { key: "billNo", label: "Bill No." },
    ],
  },
  RENT: {
    slug: "rent",
    title: "Rent & others Expense",
    short: "Rent",
    note: "Office rent, godown rent, maintenance charge and property tax.",
    repeat: ["category", "partyName", "particulars", "amount"],
    fields: [
      { key: "billMonth", label: "Rent month", type: "month", required: true },
      { key: "expenseDate", label: "Date", type: "date", required: true },
      {
        key: "category",
        label: "Type",
        type: "select",
        required: true,
        options: ["Office rent", "Godown rent", "Staff room rent", "Maintenance charge", "Property tax", "Other"],
      },
      { key: "partyName", label: "Owner / Paid to", required: true },
      { key: "particulars", label: "Property / Address" },
      { key: "billNo", label: "Receipt No." },
      { key: "dueDate", label: "Due date", type: "date" },
    ],
  },
};

export const EXPENSE_PAYMENT_FIELDS: OfficeField[] = [
  { key: "amount", label: "Bill amount (₹)", type: "number", required: true },
  { key: "payStatus", label: "Payment", type: "select", options: PAY_STATUSES, required: true },
  { key: "paidAmount", label: "Amount paid (₹)", type: "number", required: true },
  { key: "paidOn", label: "Paid on", type: "date", required: true },
  { key: "paymentMode", label: "Paid through", type: "select", options: OFFICE_PAYMENT_MODES },
  { key: "referenceNo", label: "Cheque / UPI / Ref. No." },
  { key: "paidBy", label: "Paid by" },
  { key: "remarks", label: "Remarks", type: "textarea" },
];

export function expenseHeadFromSlug(slug: unknown): ExpenseHead | null {
  return EXPENSE_HEADS.find((head) => EXPENSE_BOOKS[head].slug === slug) || null;
}

/** Columns of the Office Management total, in roadmap order. */
export const TOTAL_COLUMNS = [
  { key: "EMPLOYEES", label: "Employees" },
  { key: "STATIONERY", label: EXPENSE_BOOKS.STATIONERY.short },
  { key: "VEHICLES", label: "Vehicles" },
  { key: "ELECTRICITY", label: EXPENSE_BOOKS.ELECTRICITY.short },
  { key: "INTERNET", label: EXPENSE_BOOKS.INTERNET.short },
  { key: "OFFICE", label: EXPENSE_BOOKS.OFFICE.short },
  { key: "RENT", label: EXPENSE_BOOKS.RENT.short },
] as const;
