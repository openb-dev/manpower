import { dayUnitsForAttendance } from "@/lib/attendanceMarks";
import { prisma } from "@/lib/db";
import { dateOnly } from "@/lib/dsr";
import { isFinancialYear, monthKeysInFinancialYear } from "@/lib/financialYear";
import { designationOf } from "@/lib/movementOrder";
import {
  EXPENSE_BOOKS,
  OFFICE_PAYMENT_MODES,
  PAY_STATUSES,
  SALARY_KINDS,
  countsAgainstSalary,
  monthRange,
  payStatusOf,
  periodRange,
  type ExpenseHead,
  type OfficePeriod,
} from "@/lib/officeExpenses";
import {
  MAX_MONEY,
  OfficeInputError,
  date,
  day,
  mustDate,
  mustNum,
  mustStr,
  n,
  num,
  pick,
  positive,
  round2,
  str,
  type Input,
} from "@/lib/officeInput";
import { defaultPayslipDraft, isMonthKey, payslipFigures, payslipMonthLabel, sanitizePayslipDraft } from "@/lib/payslip";

type Range = { from: string; to: string } | null;

const NOT_FOUND = "This entry was not found. Please refresh the page.";
const LEFT = ["INACTIVE", "TERMINATED"];

const dbRange = (range: Range) => (range ? { gte: dateOnly(range.from), lte: dateOnly(range.to) } : undefined);
const inRange = (value: string, range: Range) => !range || (value >= range.from && value <= range.to);
const total = (values: number[]) => round2(values.reduce((sum, value) => sum + value, 0));

function mustMonth(input: Input, key: string, label: string) {
  const value = mustStr(input, key, label);
  if (!isMonthKey(value)) throw new OfficeInputError(`${label} is not a valid month.`);
  return value;
}

async function audit(companyId: string, userId: string | null, entityType: string, entityId: string, action: string) {
  await prisma.auditLog.create({ data: { companyId, userId, entityType, entityId, action } });
}

/* ---------- office staff ---------- */

/** Office employees, plus anyone who already has office salary entries (left or moved to another list). */
async function officeStaff(companyId: string) {
  return prisma.employee.findMany({
    where: {
      companyId,
      OR: [
        { deletedAt: null, employmentCategory: "OFFICE_EMPLOYEE" },
        { officeSalaries: { some: {} } },
        { officeSalaryPayments: { some: { deletedAt: null } } },
      ],
    },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      status: true,
      employmentCategory: true,
      deletedAt: true,
      joiningDate: true,
      basicRate: true,
      wageBasis: true,
      divisorDays: true,
      bankAccountNo: true,
      bankIfsc: true,
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
    },
    orderBy: { employeeCode: "asc" },
  });
}

type Staff = Awaited<ReturnType<typeof officeStaff>>[number];

const isCurrentStaff = (person: Staff) =>
  !person.deletedAt && person.employmentCategory === "OFFICE_EMPLOYEE" && !LEFT.includes(person.status);

async function mustStaff(companyId: string, employeeId: string) {
  const person = (await officeStaff(companyId)).find((item) => item.id === employeeId);
  if (!person) throw new OfficeInputError("This office employee was not found.");
  return person;
}

/* ---------- 1C. salary payment ---------- */

function paymentRow(row: {
  id: string;
  employeeId: string;
  monthKey: string;
  payDate: Date;
  kind: string;
  amount: unknown;
  paymentMode: string;
  referenceNo: string;
  paidBy: string;
  remarks: string;
}) {
  return {
    id: row.id,
    employeeId: row.employeeId,
    monthKey: row.monthKey,
    payDate: day(row.payDate),
    kind: row.kind,
    amount: Number(row.amount),
    paymentMode: row.paymentMode,
    referenceNo: row.referenceNo,
    paidBy: row.paidBy,
    remarks: row.remarks,
  };
}

export async function loadSalarySheet(companyId: string, monthKey: string) {
  if (!isMonthKey(monthKey)) throw new OfficeInputError("Please choose the month.");
  const range = monthRange(monthKey);
  const staff = await officeStaff(companyId);
  const employeeId = { in: staff.map((person) => person.id) };
  const [salaries, payments, payslips, marks] = await Promise.all([
    prisma.officeSalary.findMany({ where: { companyId, monthKey } }),
    prisma.officeSalaryPayment.findMany({
      where: { companyId, monthKey, deletedAt: null },
      orderBy: [{ payDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.payslip.findMany({ where: { companyId, monthKey, employeeId }, select: { employeeId: true, draft: true } }),
    prisma.attendance.findMany({
      where: { companyId, employeeId, nominalDate: dbRange(range) },
      select: { employeeId: true, status: true, overtimeHours: true },
    }),
  ]);

  const rows = staff.flatMap((person) => {
    const salary = salaries.find((item) => item.employeeId === person.id);
    const own = payments.filter((item) => item.employeeId === person.id);
    const working = isCurrentStaff(person) && day(person.joiningDate) <= range.to;
    if (!working && !salary && !own.length) return [];

    const ownMarks = marks.filter((mark) => mark.employeeId === person.id);
    const days = ownMarks.length
      ? ownMarks.reduce((sum, mark) => sum + dayUnitsForAttendance(mark.status, Number(mark.overtimeHours || 0)), 0)
      : null;
    // Same calculation as the Payslip page, so both show one figure.
    const slip = payslips.find((item) => item.employeeId === person.id);
    const base = defaultPayslipDraft(person, days);
    const suggested =
      slip || (days !== null && person.basicRate)
        ? payslipFigures(slip ? sanitizePayslipDraft(slip.draft, base) : base).net
        : null;

    const payable = salary ? Number(salary.payable) : null;
    const paid = total(own.filter((item) => countsAgainstSalary(item.kind)).map((item) => Number(item.amount)));
    const extra = total(own.filter((item) => !countsAgainstSalary(item.kind)).map((item) => Number(item.amount)));
    return [
      {
        id: person.id,
        employeeCode: person.employeeCode,
        fullName: person.fullName,
        designation: designationOf(person),
        bank: [person.bankAccountNo, person.bankIfsc].filter(Boolean).join(" / "),
        days,
        suggested,
        suggestedFrom: suggested === null ? "" : slip ? "Payslip" : "Attendance",
        payable,
        paid,
        extra,
        balance: payable === null ? null : round2(payable - paid),
      },
    ];
  });

  const names = new Map(staff.map((person) => [person.id, person]));
  return {
    rows,
    payments: payments.map((row) => ({
      ...paymentRow(row),
      employeeCode: names.get(row.employeeId)?.employeeCode || "",
      fullName: names.get(row.employeeId)?.fullName || "",
    })),
  };
}

export async function saveSalaryPayable(companyId: string, userId: string | null, employeeId: string, input: Input) {
  const person = await mustStaff(companyId, employeeId);
  const monthKey = mustMonth(input, "monthKey", "Salary month");
  const payable = mustNum(input, "payable", "Salary", MAX_MONEY);
  const saved = await prisma.officeSalary.upsert({
    where: { employeeId_monthKey: { employeeId: person.id, monthKey } },
    create: { companyId, employeeId: person.id, monthKey, payable },
    update: { payable },
  });
  await audit(companyId, userId, "OFFICE_SALARY", saved.id, "SAVE");
}

export async function saveSalaryPayment(
  companyId: string,
  userId: string | null,
  id: string | null,
  employeeId: string,
  input: Input,
) {
  const person = await mustStaff(companyId, employeeId);
  const data = {
    employeeId: person.id,
    monthKey: mustMonth(input, "monthKey", "Salary month"),
    payDate: mustDate(input, "payDate", "the payment date"),
    kind: pick(input, "kind", "what the payment is for", SALARY_KINDS, true),
    amount: positive(mustNum(input, "amount", "Amount", MAX_MONEY), "Amount"),
    paymentMode: pick(input, "paymentMode", "how it was paid", OFFICE_PAYMENT_MODES),
    referenceNo: str(input, "referenceNo"),
    paidBy: str(input, "paidBy"),
    remarks: str(input, "remarks", 1000),
  };
  let savedId = id;
  if (id) {
    const { count } = await prisma.officeSalaryPayment.updateMany({ where: { id, companyId, deletedAt: null }, data });
    if (!count) throw new OfficeInputError(NOT_FOUND);
  } else {
    savedId = (await prisma.officeSalaryPayment.create({ data: { ...data, companyId } })).id;
  }
  await audit(companyId, userId, "OFFICE_SALARY_PAYMENT", savedId as string, id ? "EDIT" : "CREATE");
}

export async function deleteSalaryPayment(companyId: string, userId: string | null, id: string) {
  const { count } = await prisma.officeSalaryPayment.updateMany({
    where: { id, companyId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  if (!count) throw new OfficeInputError(NOT_FOUND);
  await audit(companyId, userId, "OFFICE_SALARY_PAYMENT", id, "DELETE");
}

/* ---------- 1D. individual ledger ---------- */

export async function loadEmployeeLedger(companyId: string, employeeId: string, period: OfficePeriod) {
  const staff = (await officeStaff(companyId)).map((person) => ({
    id: person.id,
    employeeCode: person.employeeCode,
    fullName: person.fullName,
  }));
  const person = staff.find((item) => item.id === employeeId) || null;
  if (!person) return { staff, person: null, rows: [], due: 0, paid: 0, balance: 0 };

  const range = periodRange(period);
  const where = { companyId, employeeId: person.id };
  const [salaries, payments] = await Promise.all([
    prisma.officeSalary.findMany({ where }),
    prisma.officeSalaryPayment.findMany({ where: { ...where, deletedAt: null }, orderBy: { createdAt: "asc" } }),
  ]);
  const entries = [
    // Salary becomes due on the last day of its month.
    ...salaries.map((row) => ({
      id: row.id,
      date: monthRange(row.monthKey).to,
      details: `Salary for ${payslipMonthLabel(row.monthKey)}`,
      reference: "",
      due: Number(row.payable),
      paid: 0,
    })),
    ...payments.map((row) => ({
      id: row.id,
      date: day(row.payDate),
      details: [`${row.kind} paid (${payslipMonthLabel(row.monthKey)})`, row.remarks].filter(Boolean).join(" - "),
      reference: [row.paymentMode, row.referenceNo].filter(Boolean).join(" / "),
      // Bonus and reimbursement are given on top of salary, so they do not change the balance.
      due: countsAgainstSalary(row.kind) ? 0 : Number(row.amount),
      paid: Number(row.amount),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const before = range ? entries.filter((row) => row.date < range.from) : [];
  const opening = round2(total(before.map((row) => row.due)) - total(before.map((row) => row.paid)));
  let balance = opening;
  const shown = entries
    .filter((row) => inRange(row.date, range))
    .map((row) => ({ ...row, balance: (balance = round2(balance + row.due - row.paid)) }));
  const rows: { id: string; date: string; details: string; reference: string; due: number | null; paid: number | null; balance: number }[] =
    range && before.length
      ? [
          { id: "opening", date: range.from, details: "Opening balance", reference: "", due: null, paid: null, balance: opening },
          ...shown,
        ]
      : shown;
  return {
    staff,
    person,
    rows,
    due: total(shown.map((row) => row.due)),
    paid: total(shown.map((row) => row.paid)),
    balance,
  };
}

/* ---------- 1E. total expenses of employees ---------- */

export async function loadEmployeeExpenses(companyId: string, period: OfficePeriod) {
  const range = periodRange(period);
  const [staff, salaries, payments] = await Promise.all([
    officeStaff(companyId),
    prisma.officeSalary.findMany({ where: { companyId } }),
    prisma.officeSalaryPayment.findMany({ where: { companyId, deletedAt: null } }),
  ]);
  const upto = (value: string) => !range || value <= range.to;

  const rows = staff.flatMap((person) => {
    const due = salaries
      .filter((row) => row.employeeId === person.id)
      .map((row) => ({ date: monthRange(row.monthKey).to, amount: Number(row.payable) }));
    const paid = payments
      .filter((row) => row.employeeId === person.id)
      .map((row) => ({ date: day(row.payDate), kind: row.kind, amount: Number(row.amount) }));
    const now = paid.filter((row) => inRange(row.date, range));
    const of = (kind: string) => total(now.filter((row) => row.kind === kind).map((row) => row.amount));
    const dueNow = due.filter((row) => inRange(row.date, range));
    const balance = round2(
      total(due.filter((row) => upto(row.date)).map((row) => row.amount)) -
        total(paid.filter((row) => upto(row.date) && countsAgainstSalary(row.kind)).map((row) => row.amount)),
    );
    if (!isCurrentStaff(person) && !now.length && !dueNow.length && !balance) return [];
    return [
      {
        id: person.id,
        employeeCode: person.employeeCode,
        fullName: person.fullName,
        due: total(dueNow.map((row) => row.amount)),
        salary: of("Salary"),
        advance: of("Advance"),
        bonus: of("Bonus"),
        reimbursement: of("Reimbursement"),
        total: total(now.map((row) => row.amount)),
        balance,
      },
    ];
  });
  return { rows };
}

/* ---------- 2, 4, 5, 6, 7. office expense books ---------- */

export async function loadExpenses(companyId: string, head: ExpenseHead, period: OfficePeriod) {
  const rows = await prisma.officeExpense.findMany({
    where: { companyId, head, deletedAt: null, expenseDate: dbRange(periodRange(period)) },
    orderBy: [{ expenseDate: "asc" }, { createdAt: "asc" }],
  });
  return {
    rows: rows.map((row) => {
      const amount = Number(row.amount);
      const paidAmount = Number(row.paidAmount);
      return {
        id: row.id,
        expenseDate: day(row.expenseDate),
        billMonth: row.billMonth,
        category: row.category,
        particulars: row.particulars,
        partyName: row.partyName,
        accountNo: row.accountNo,
        billNo: row.billNo,
        dueDate: day(row.dueDate),
        quantity: n(row.quantity),
        unit: row.unit,
        rate: n(row.rate),
        readingFrom: n(row.readingFrom),
        readingTo: n(row.readingTo),
        amount,
        paidAmount,
        balance: round2(amount - paidAmount),
        payStatus: payStatusOf(amount, paidAmount),
        paidOn: day(row.paidOn),
        paymentMode: row.paymentMode,
        referenceNo: row.referenceNo,
        paidBy: row.paidBy,
        remarks: row.remarks,
      };
    }),
  };
}

function paymentData(input: Input, amount: number) {
  const status = pick(input, "payStatus", "the payment", PAY_STATUSES, true);
  if (status === "Not paid") return { paidAmount: 0, paidOn: null, paymentMode: "", referenceNo: "", paidBy: "" };
  let paidAmount = amount;
  if (status === "Part paid") {
    paidAmount = positive(mustNum(input, "paidAmount", "Amount paid", MAX_MONEY), "Amount paid");
    if (paidAmount >= amount) throw new OfficeInputError("Amount paid must be less than the bill. If all is paid, choose Paid.");
  }
  return {
    paidAmount,
    paidOn: mustDate(input, "paidOn", "the paid on date"),
    paymentMode: pick(input, "paymentMode", "how it was paid", OFFICE_PAYMENT_MODES),
    referenceNo: str(input, "referenceNo"),
    paidBy: str(input, "paidBy"),
  };
}

function expenseData(head: ExpenseHead, input: Input) {
  const { fields } = EXPENSE_BOOKS[head];
  // Only the fields of this book are saved, whatever the browser sends.
  const has = (key: string) => fields.some((field) => field.key === key);
  const text = (key: string) => {
    const field = fields.find((item) => item.key === key);
    if (!field) return "";
    if (field.options) return pick(input, key, field.label, field.options, field.required);
    return field.required ? mustStr(input, key, field.label) : str(input, key);
  };
  const number = (key: string, label: string) => (has(key) ? num(input, key, label, MAX_MONEY) : null);

  const readingFrom = number("readingFrom", "Previous reading");
  const readingTo = number("readingTo", "Present reading");
  if (readingFrom !== null && readingTo !== null && readingTo < readingFrom) {
    throw new OfficeInputError("Present reading cannot be less than the previous reading.");
  }
  const amount = positive(mustNum(input, "amount", "Bill amount", MAX_MONEY), "Bill amount");
  return {
    expenseDate: mustDate(input, "expenseDate", "the date"),
    billMonth: has("billMonth") ? mustMonth(input, "billMonth", "Bill month") : "",
    category: text("category"),
    particulars: text("particulars"),
    partyName: text("partyName"),
    accountNo: text("accountNo"),
    billNo: text("billNo"),
    dueDate: has("dueDate") ? date(input, "dueDate", "Due date") : null,
    quantity: number("quantity", "Quantity"),
    unit: text("unit"),
    rate: number("rate", "Rate"),
    readingFrom,
    readingTo,
    amount,
    ...paymentData(input, amount),
    remarks: str(input, "remarks", 1000),
  };
}

export async function saveExpense(
  companyId: string,
  userId: string | null,
  head: ExpenseHead,
  id: string | null,
  input: Input,
) {
  const data = expenseData(head, input);
  // A monthly bill is one entry. (One shop bill can have many items, so those books are not checked.)
  if (data.billMonth && data.billNo) {
    const same = await prisma.officeExpense.findFirst({
      where: {
        companyId,
        head,
        deletedAt: null,
        billNo: { equals: data.billNo, mode: "insensitive" },
        partyName: { equals: data.partyName, mode: "insensitive" },
        ...(id ? { NOT: { id } } : {}),
      },
      select: { expenseDate: true },
    });
    if (same) throw new OfficeInputError(`Bill No. ${data.billNo} is already entered.`);
  }
  let savedId = id;
  if (id) {
    const { count } = await prisma.officeExpense.updateMany({ where: { id, companyId, head, deletedAt: null }, data });
    if (!count) throw new OfficeInputError(NOT_FOUND);
  } else {
    savedId = (await prisma.officeExpense.create({ data: { ...data, companyId, head } })).id;
  }
  await audit(companyId, userId, "OFFICE_EXPENSE", savedId as string, id ? "EDIT" : "CREATE");
}

export async function deleteExpense(companyId: string, userId: string | null, head: ExpenseHead, id: string) {
  const { count } = await prisma.officeExpense.updateMany({
    where: { id, companyId, head, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  if (!count) throw new OfficeInputError(NOT_FOUND);
  await audit(companyId, userId, "OFFICE_EXPENSE", id, "DELETE");
}

/* ---------- 8. total expedition ---------- */

/**
 * Month by month total of all Office Management books. Employees count when money is paid;
 * bills and vehicle entries count on their own date.
 */
export async function loadOfficeTotal(companyId: string, fy: string) {
  if (!isFinancialYear(fy)) throw new OfficeInputError("Please choose the year.");
  const dates = dbRange(periodRange({ fy, month: "" }));
  const base = { companyId, deletedAt: null };
  const [payments, expenses, fuels, services] = await Promise.all([
    prisma.officeSalaryPayment.findMany({ where: { ...base, payDate: dates }, select: { payDate: true, amount: true } }),
    prisma.officeExpense.findMany({
      where: { ...base, expenseDate: dates },
      select: { head: true, expenseDate: true, amount: true, paidAmount: true },
    }),
    prisma.vehicleFuel.findMany({ where: { ...base, fuelDate: dates }, select: { fuelDate: true, amount: true } }),
    prisma.vehicleService.findMany({ where: { ...base, serviceDate: dates }, select: { serviceDate: true, amount: true } }),
  ]);
  const costs = [
    ...payments.map((row) => ({ head: "EMPLOYEES", date: row.payDate, amount: Number(row.amount), unpaid: 0 })),
    ...expenses.map((row) => ({
      head: row.head,
      date: row.expenseDate,
      amount: Number(row.amount),
      unpaid: Number(row.amount) - Number(row.paidAmount),
    })),
    ...fuels.map((row) => ({ head: "VEHICLES", date: row.fuelDate, amount: Number(row.amount), unpaid: 0 })),
    ...services.map((row) => ({ head: "VEHICLES", date: row.serviceDate, amount: Number(row.amount), unpaid: 0 })),
  ].map((row) => ({ ...row, monthKey: day(row.date).slice(0, 7) }));

  const rows = monthKeysInFinancialYear(fy).map((monthKey) => {
    const month = costs.filter((row) => row.monthKey === monthKey);
    const of = (head: string) => total(month.filter((row) => row.head === head).map((row) => row.amount));
    return {
      id: monthKey,
      monthKey,
      EMPLOYEES: of("EMPLOYEES"),
      STATIONERY: of("STATIONERY"),
      VEHICLES: of("VEHICLES"),
      ELECTRICITY: of("ELECTRICITY"),
      INTERNET: of("INTERNET"),
      OFFICE: of("OFFICE"),
      RENT: of("RENT"),
      total: total(month.map((row) => row.amount)),
      unpaid: total(month.map((row) => row.unpaid)),
    };
  });
  return { rows };
}
