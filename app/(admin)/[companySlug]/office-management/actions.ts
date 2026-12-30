"use server";

import { officeErrorText, requireOfficeAdmin } from "@/lib/officeAccess";
import { EXPENSE_HEADS, type ExpenseHead, type OfficePeriod } from "@/lib/officeExpenses";
import { OfficeInputError } from "@/lib/officeInput";
import {
  deleteExpense,
  deleteSalaryPayment,
  loadEmployeeExpenses,
  loadEmployeeLedger,
  loadExpenses,
  loadOfficeTotal,
  loadSalarySheet,
  saveExpense,
  saveSalaryPayable,
  saveSalaryPayment,
} from "@/modules/office/services";

type Values = Record<string, string>;
type Access = Awaited<ReturnType<typeof requireOfficeAdmin>>;

async function load<T extends object>(companySlug: string, work: (access: Access) => Promise<T>) {
  try {
    const access = await requireOfficeAdmin(companySlug);
    return { data: { ...(await work(access)), companyName: access.companyName }, error: "" };
  } catch (error) {
    return { data: null, error: officeErrorText("office", error, "This could not be loaded. Please try again.") };
  }
}

async function change(companySlug: string, work: (access: Access) => Promise<void>) {
  try {
    await work(await requireOfficeAdmin(companySlug));
    return { error: "" };
  } catch (error) {
    return { error: officeErrorText("office", error, "This could not be saved. Please try again.") };
  }
}

function safePeriod(period: OfficePeriod): OfficePeriod {
  return { fy: String(period?.fy || ""), month: String(period?.month || "") };
}

function mustHead(head: ExpenseHead) {
  if (!EXPENSE_HEADS.includes(head)) throw new OfficeInputError("This page was not found.");
  return head;
}

/* ---------- salary ---------- */

export async function loadSalaries(companySlug: string, monthKey: string) {
  return load(companySlug, ({ companyId }) => loadSalarySheet(companyId, String(monthKey)));
}

export async function setSalary(companySlug: string, employeeId: string, values: Values) {
  return change(companySlug, ({ companyId, userId }) =>
    saveSalaryPayable(companyId, userId, String(employeeId), values || {}),
  );
}

export async function payEmployee(companySlug: string, id: string | null, employeeId: string, values: Values) {
  return change(companySlug, ({ companyId, userId }) =>
    saveSalaryPayment(companyId, userId, id ? String(id) : null, String(employeeId), values || {}),
  );
}

export async function removeSalaryPayment(companySlug: string, id: string) {
  return change(companySlug, ({ companyId, userId }) => deleteSalaryPayment(companyId, userId, String(id)));
}

export async function loadLedger(companySlug: string, employeeId: string, period: OfficePeriod) {
  return load(companySlug, ({ companyId }) => loadEmployeeLedger(companyId, String(employeeId || ""), safePeriod(period)));
}

export async function loadEmployeeTotals(companySlug: string, period: OfficePeriod) {
  return load(companySlug, ({ companyId }) => loadEmployeeExpenses(companyId, safePeriod(period)));
}

/* ---------- office expense books ---------- */

export async function loadExpenseBook(companySlug: string, head: ExpenseHead, period: OfficePeriod) {
  return load(companySlug, ({ companyId }) => loadExpenses(companyId, mustHead(head), safePeriod(period)));
}

export async function saveExpenseEntry(companySlug: string, head: ExpenseHead, id: string | null, values: Values) {
  return change(companySlug, ({ companyId, userId }) =>
    saveExpense(companyId, userId, mustHead(head), id ? String(id) : null, values || {}),
  );
}

export async function removeExpenseEntry(companySlug: string, head: ExpenseHead, id: string) {
  return change(companySlug, ({ companyId, userId }) => deleteExpense(companyId, userId, mustHead(head), String(id)));
}

/* ---------- total ---------- */

export async function loadTotalExpedition(companySlug: string, fy: string) {
  return load(companySlug, ({ companyId }) => loadOfficeTotal(companyId, String(fy)));
}
