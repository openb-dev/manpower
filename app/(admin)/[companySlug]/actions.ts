"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth";
import { isNkCompany } from "@/lib/nkLogo";
import { prisma } from "@/lib/db";
import { aadhaarDisplayOf, ensurePeople } from "@/lib/personIdentity";
import { ApplicantStatus, AttendanceStatus, EmployeeKind, EmploymentCategory, Role } from "@prisma/client";
import { isEmploymentCategory } from "@/lib/employmentCategory";
import { canAccessModule } from "@/lib/officeRoles";
import { dayUnitsForAttendance } from "@/lib/attendanceMarks";
import { isMonthKey, sanitizePayslipDraft } from "@/lib/payslip";
import {
  defaultExperienceCertificateDraft,
  sanitizeExperienceCertificateDraft,
} from "@/lib/experienceCertificate";
import { listApplicants } from "@/modules/applicants/services";
import { ensureApplicantNumbers } from "@/lib/applicationNumbers";
import { ensureNkDutySites, sortDutySites } from "@/lib/nkSites";
import { assignEmployeeSite, listEmployees, listIdCardEmployees } from "@/modules/employees/services";
import {
  fillWorkingDays,
  getMonthlyAttendanceSummary,
  lockMonthAttendance,
  setAttendanceDay,
} from "@/modules/attendance/services";

async function requireCompany(companySlug: string) {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized: Sign in required.");

  const company = await prisma.company.findUnique({
    where: { slug: companySlug },
  });
  if (!company) throw new Error("Company not found.");

  const user = session.user as any;
  if (user.role !== Role.SUPER_ADMIN && user.companyId !== company.id) {
    throw new Error("Forbidden: You do not have access to this company's books.");
  }

  return { user, company };
}

function convertForClient(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof (value as { toNumber?: unknown }).toNumber === "function") {
    const n = (value as { toNumber: () => number }).toNumber();
    return Number.isFinite(n) ? n : String(value);
  }
  if (Array.isArray(value)) return value.map(convertForClient);
  const out: Record<string, unknown> = {};
  for (const [key, current] of Object.entries(value as Record<string, unknown>)) {
    out[key] = convertForClient(current);
  }
  return out;
}

function toClientJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(convertForClient(value))) as T;
}

async function loadDutySites(companyId: string) {
  await ensureNkDutySites(companyId);
  return sortDutySites(
    await prisma.site.findMany({
      where: { companyId, active: true },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
  );
}

export async function loadApplicantBook(
  companySlug: string,
  opts: { search?: string; status?: string } = {},
) {
  try {
    const { company } = await requireCompany(companySlug);
    const status =
      opts.status && opts.status !== "ALL" ? (opts.status as ApplicantStatus) : undefined;
    const data = await listApplicants({
      companyId: company.id,
      search: opts.search?.trim() || undefined,
      status,
      limit: 500,
    });
    const sites = await loadDutySites(company.id);
    return toClientJson({ ...data, sites, error: "" });
  } catch (error) {
    console.error("[loadApplicantBook]", error);
    return {
      items: [],
      total: 0,
      sites: [],
      error: "The applicant book could not be loaded.",
    };
  }
}

export async function loadApplicantDetail(companySlug: string, applicantId: string) {
  const { company } = await requireCompany(companySlug);
  await ensureApplicantNumbers(company.id);
  await ensurePeople(company.id);
  const applicant = await prisma.applicant.findFirst({
    where: { id: applicantId, companyId: company.id, deletedAt: null },
    include: {
      jobRole: { select: { id: true, name: true, code: true } },
      roleCategory: { select: { id: true, name: true, code: true } },
      employee: { select: { id: true, employeeCode: true } },
      person: { select: { aadhaarEncrypted: true, aadhaarLast4: true } },
      remarks: {
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!applicant) throw new Error("Applicant not found in this company.");
  const { aadhaarEncrypted, aadhaarHash: _aadhaarHash, person, ...safe } = applicant;
  const aadhaarDisplay = aadhaarDisplayOf({ person, aadhaarEncrypted, aadhaarLast4: applicant.aadhaarLast4 });
  const formData = {
    ...((revealFormAadhaar(applicant.formData, aadhaarDisplay) as Record<string, unknown>) || {}),
    applicationNo: applicant.applicationNo || (applicant.formData as any)?.applicationNo || "",
  };
  return toClientJson({
    ...safe,
    applicationNo: applicant.applicationNo || formData.applicationNo || null,
    formData,
    aadhaarDisplay,
  });
}

export async function loadEmployeeBook(
  companySlug: string,
  opts: { search?: string; kind?: string; employmentCategory?: string } = {},
) {
  const { user, company } = await requireCompany(companySlug);
  const kind: EmployeeKind | undefined =
    opts.kind === "EMPLOYEE" || opts.kind === "OLD_EMPLOYEE" ? opts.kind : undefined;
  const employmentCategory: EmploymentCategory | undefined = isEmploymentCategory(opts.employmentCategory)
    ? opts.employmentCategory
    : undefined;
  const data = await listEmployees({
    companyId: company.id,
    search: opts.search?.trim() || undefined,
    kind,
    employmentCategory,
    limit: 500,
  });
  const sites = await loadDutySites(company.id);
  // Same roles that can make someone an employee may change their category.
  return toClientJson({ ...data, sites, canChangeCategory: canAccessModule(user.role, "applicants") });
}

export async function loadIdCardBook(companySlug: string, search?: string) {
  const { company } = await requireCompany(companySlug);
  const rows = await listIdCardEmployees({
    companyId: company.id,
    search: search?.trim() || undefined,
  });
  return toClientJson({
    company: {
      id: company.id,
      slug: company.slug,
      legalName: company.legalName,
      shortName: company.shortName,
    },
    rows,
  });
}

async function requirePayslipEmployee(companySlug: string, employeeId: string, monthKey: string) {
  const { company } = await requireCompany(companySlug);
  if (!isMonthKey(monthKey)) throw new Error("Please choose the month.");
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: company.id, deletedAt: null },
    select: { id: true },
  });
  if (!employee) throw new Error("Employee not found in this company.");
  return { companyId: company.id, employeeId: employee.id };
}

/** The saved payslip for the month, and the payable days marked in attendance (null if none marked). */
export async function loadPayslip(companySlug: string, employeeId: string, monthKey: string) {
  const ids = await requirePayslipEmployee(companySlug, employeeId, monthKey);
  const [year, month] = monthKey.split("-").map(Number);
  const [saved, marks] = await Promise.all([
    prisma.payslip.findFirst({ where: { ...ids, monthKey }, select: { draft: true } }),
    prisma.attendance.findMany({
      where: { ...ids, nominalDate: { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) } },
      select: { status: true, overtimeHours: true },
    }),
  ]);
  const attendanceDays = marks.length
    ? marks.reduce((sum, mark) => sum + dayUnitsForAttendance(mark.status, Number(mark.overtimeHours || 0)), 0)
    : null;
  return toClientJson({ draft: saved?.draft ?? null, attendanceDays });
}

/** Employees who already have a payslip for the month. */
export async function listPayslipEmployeeIds(companySlug: string, monthKey: string) {
  const { company } = await requireCompany(companySlug);
  if (!isMonthKey(monthKey)) return [];
  const rows = await prisma.payslip.findMany({
    where: { companyId: company.id, monthKey },
    select: { employeeId: true },
  });
  return rows.map((row) => row.employeeId);
}

export async function savePayslip(companySlug: string, employeeId: string, monthKey: string, draft: unknown) {
  const ids = await requirePayslipEmployee(companySlug, employeeId, monthKey);
  const clean = sanitizePayslipDraft(draft);
  await prisma.payslip.upsert({
    where: { employeeId_monthKey: { employeeId: ids.employeeId, monthKey } },
    create: { ...ids, monthKey, draft: clean },
    update: { draft: clean },
  });
  return { success: true };
}

export async function loadMovementOrderBook(companySlug: string, search?: string) {
  return loadIdCardBook(companySlug, search);
}

/**
 * Stamp and signature image as a data URL, or null when the file is not on this server.
 * It is kept out of git and `public/` so that only signed-in company users can get it.
 */
export async function loadCompanyStamp(companySlug: string): Promise<string | null> {
  const { company } = await requireCompany(companySlug);
  if (!isNkCompany(company.slug)) return null;
  try {
    const image = await readFile(path.join(process.cwd(), "private", "nk-signature.png"));
    return `data:image/png;base64,${image.toString("base64")}`;
  } catch (error) {
    console.warn("[loadCompanyStamp] private/nk-signature.png could not be read.", error);
    return null;
  }
}

export async function loadSavedMovementOrder(companySlug: string, employeeId: string) {
  const { company } = await requireCompany(companySlug);
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: company.id, deletedAt: null },
    select: { id: true },
  });
  if (!employee) throw new Error("Employee not found in this company.");

  const saved = await prisma.movementOrder.findFirst({
    where: { employeeId: employee.id, companyId: company.id },
    select: { draft: true },
  });
  return toClientJson(saved?.draft ?? null);
}

export async function saveMovementOrder(companySlug: string, employeeId: string, draft: unknown) {
  const { company } = await requireCompany(companySlug);
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: company.id, deletedAt: null },
    select: { id: true },
  });
  if (!employee) throw new Error("Employee not found in this company.");
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
    throw new Error("Movement order details are missing.");
  }

  const payload = draft as Record<string, unknown>;
  const savedDraft = {
    toLine1: String(payload.toLine1 ?? "").trim().slice(0, 200),
    toLine2: String(payload.toLine2 ?? "").trim().slice(0, 200),
    toLine3: String(payload.toLine3 ?? "").trim().slice(0, 200),
    toLine4: String(payload.toLine4 ?? "").trim().slice(0, 200),
    refNo: String(payload.refNo ?? "").trim().slice(0, 40),
    date: String(payload.date ?? "").trim().slice(0, 40),
    action: payload.action === "withdrawn" ? "withdrawn" : "posted",
    direction: payload.direction === "from" ? "from" : "at",
    site: String(payload.site ?? "").trim().slice(0, 200),
    effectFrom: String(payload.effectFrom ?? "").trim().slice(0, 40),
    inPlaceOf1: String(payload.inPlaceOf1 ?? "").trim().slice(0, 200),
    inPlaceOf2: String(payload.inPlaceOf2 ?? "").trim().slice(0, 200),
    nomineeDob: String(payload.nomineeDob ?? "").trim().slice(0, 40),
  };

  const existing = await prisma.movementOrder.findFirst({
    where: { employeeId: employee.id, companyId: company.id },
    select: { id: true },
  });
  if (existing) {
    await prisma.movementOrder.update({
      where: { id: existing.id },
      data: { draft: savedDraft },
    });
  } else {
    await prisma.movementOrder.create({
      data: {
        companyId: company.id,
        employeeId: employee.id,
        draft: savedDraft,
      },
    });
  }
  return toClientJson({ ok: true, draft: savedDraft });
}

export async function assignStaffSite(companySlug: string, employeeId: string, siteId: string) {
  const { user, company } = await requireCompany(companySlug);
  return assignEmployeeSite({
    companyId: company.id,
    userId: user.id,
    employeeId,
    siteId,
  });
}

export async function loadAccountsBook(companySlug: string) {
  const { company } = await requireCompany(companySlug);
  const invoices = await prisma.invoice.findMany({
    where: { companyId: company.id, deletedAt: null },
    include: { contract: true, lines: true },
    orderBy: { createdAt: "desc" },
  });
  const contracts = await prisma.contract.findMany({
    where: { companyId: company.id, deletedAt: null },
    select: {
      id: true,
      clientName: true,
      departmentName: true,
      agreementNo: true,
      workName: true,
      tenderNo: true,
    },
    orderBy: { clientName: "asc" },
  });
  return toClientJson({
    company: {
      slug: company.slug,
      legalName: company.legalName,
      shortName: company.shortName,
      gstin: company.gstin,
      stateName: company.stateName,
      stateCode: company.stateCode,
      sac: company.sac,
    },
    invoices,
    contracts,
  });
}

export async function loadProcurementBook(companySlug: string, financialYear?: string | null) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const fy = isFinancialYear(financialYear) ? financialYear : null;
  const fyWhere = fy ? { financialYear: fy } : {};
  const purchases = await prisma.purchase.findMany({
    where: { companyId: company.id, deletedAt: null, ...fyWhere },
    include: { contract: true },
    orderBy: { purchaseDate: "asc" },
  });
  const [contracts, sites] = await Promise.all([
    prisma.contract.findMany({
      where: { companyId: company.id, deletedAt: null, ...fyWhere },
      select: { id: true, clientName: true, workName: true, contractType: true },
    }),
    loadDutySites(company.id),
  ]);
  return toClientJson({
    company: {
      id: company.id,
      slug: company.slug,
      shortName: company.shortName,
      legalName: company.legalName,
    },
    purchases,
    contracts,
    sites,
  });
}

export async function loadFinanceBook(companySlug: string) {
  const { company } = await requireCompany(companySlug);
  const entries = await prisma.$queryRaw<any[]>`
    SELECT id, company_id AS "companyId", entry_date AS "entryDate", narration,
           voucher_number AS "voucherNumber", debit_amount AS "debitAmount",
           credit_amount AS "creditAmount", category,
           payment_mode AS "paymentMode", cheque_no AS "chequeNo",
           created_at AS "createdAt"
    FROM ledger_entries
    WHERE company_id = ${company.id}
    ORDER BY entry_date DESC
  `;
  const totalCredit = entries.reduce((acc, curr) => acc + Number(curr.creditAmount), 0);
  const totalDebit = entries.reduce((acc, curr) => acc + Number(curr.debitAmount), 0);
  return toClientJson({
    entries,
    totalCredit,
    totalDebit,
    balance: totalCredit - totalDebit,
  });
}

export async function loadAttendanceBook(
  companySlug: string,
  monthKey: string,
  opts: { officeOnly?: boolean } = {},
) {
  const { company } = await requireCompany(companySlug);
  const [data, sites] = await Promise.all([
    getMonthlyAttendanceSummary({
      companyId: company.id,
      monthKey,
      employmentCategory: opts.officeOnly ? EmploymentCategory.OFFICE_EMPLOYEE : undefined,
    }),
    loadDutySites(company.id),
  ]);
  return toClientJson({
    ...data,
    sites,
    companyName: company.legalName || company.shortName,
  });
}

export async function saveAttendanceDay(
  companySlug: string,
  input: {
    employeeId: string;
    siteId?: string | null;
    nominalDate: string;
    status?: AttendanceStatus | null;
    mark?: string | null;
    overtimeHours?: number;
  },
) {
  const { user, company } = await requireCompany(companySlug);
  return setAttendanceDay({
    companyId: company.id,
    markedBy: user.name || user.email || user.id,
    employeeId: input.employeeId,
    siteId: input.siteId,
    nominalDate: input.nominalDate,
    status: input.status,
    mark: input.mark,
    overtimeHours: input.overtimeHours,
  });
}

export async function fillAttendanceMonth(
  companySlug: string,
  monthKey: string,
  throughDay?: number,
  opts: { officeOnly?: boolean } = {},
) {
  const { user, company } = await requireCompany(companySlug);
  return fillWorkingDays({
    companyId: company.id,
    markedBy: user.name || user.email || user.id,
    monthKey,
    throughDay,
    employmentCategory: opts.officeOnly ? EmploymentCategory.OFFICE_EMPLOYEE : undefined,
  });
}

export async function lockAttendanceMonth(companySlug: string, monthKey: string) {
  const { user, company } = await requireCompany(companySlug);
  return lockMonthAttendance({
    companyId: company.id,
    monthKey,
    lockedBy: user.name || user.email || user.id,
  });
}

/** Work Expenditure labour sheet — separate from Employee → Attendance */
export async function loadLabourAttendanceBook(
  companySlug: string,
  monthKey: string,
  track: string,
  nameOfWork?: string,
  financialYear?: string | null,
) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const { listLabourAttendance } = await import("@/modules/labourAttendance/services");
  const fy = isFinancialYear(financialYear) ? financialYear : null;
  const data = await listLabourAttendance({
    companyId: company.id,
    track,
    monthKey,
    nameOfWork,
    financialYear: fy,
  });
  return toClientJson({
    ...data,
    companyName: company.legalName || company.shortName,
  });
}

export async function listLabourAttendanceSheetsAction(
  companySlug: string,
  track: string,
  financialYear?: string | null,
) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const { listLabourAttendanceSheets } = await import("@/modules/labourAttendance/services");
  const fy = isFinancialYear(financialYear) ? financialYear : null;
  return toClientJson(
    await listLabourAttendanceSheets({ companyId: company.id, track, financialYear: fy }),
  );
}

export async function renameLabourAttendanceSheetAction(
  companySlug: string,
  input: {
    track: string;
    monthKey: string;
    fromNameOfWork: string;
    toNameOfWork: string;
    financialYear?: string | null;
  },
) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const { renameLabourAttendanceSheet } = await import("@/modules/labourAttendance/services");
  const fy = isFinancialYear(input.financialYear) ? input.financialYear : null;
  return renameLabourAttendanceSheet({
    companyId: company.id,
    track: input.track,
    monthKey: input.monthKey,
    fromNameOfWork: input.fromNameOfWork,
    toNameOfWork: input.toNameOfWork,
    financialYear: fy,
  });
}

export async function saveLabourAttendanceDay(
  companySlug: string,
  input: {
    rowId?: string | null;
    track: string;
    monthKey: string;
    nameOfWork?: string;
    departmentName?: string;
    location?: string;
    jobDescription?: string;
    fullName: string;
    designation?: string;
    wagePerDay?: number | string | null;
    day: number;
    mark: string | null;
    sortOrder?: number;
    financialYear?: string | null;
  },
) {
  const { company } = await requireCompany(companySlug);
  const { saveLabourAttendanceMark } = await import("@/modules/labourAttendance/services");
  return toClientJson(
    await saveLabourAttendanceMark({
      companyId: company.id,
      rowId: input.rowId,
      track: input.track,
      monthKey: input.monthKey,
      nameOfWork: input.nameOfWork,
      departmentName: input.departmentName,
      location: input.location,
      jobDescription: input.jobDescription,
      fullName: input.fullName,
      designation: input.designation,
      wagePerDay: input.wagePerDay,
      day: input.day,
      mark: input.mark,
      sortOrder: input.sortOrder,
      financialYear: input.financialYear,
    }),
  );
}

export async function saveLabourAttendancePerson(
  companySlug: string,
  input: {
    rowId?: string | null;
    track: string;
    monthKey: string;
    nameOfWork?: string;
    departmentName?: string;
    location?: string;
    jobDescription?: string;
    fullName: string;
    designation?: string;
    wagePerDay?: number | string | null;
    sortOrder?: number;
    financialYear?: string | null;
  },
) {
  const { company } = await requireCompany(companySlug);
  const { saveLabourAttendanceRowMeta } = await import("@/modules/labourAttendance/services");
  return toClientJson(
    await saveLabourAttendanceRowMeta({
      companyId: company.id,
      rowId: input.rowId,
      track: input.track,
      monthKey: input.monthKey,
      nameOfWork: input.nameOfWork,
      departmentName: input.departmentName,
      location: input.location,
      jobDescription: input.jobDescription,
      fullName: input.fullName,
      designation: input.designation,
      wagePerDay: input.wagePerDay,
      sortOrder: input.sortOrder,
      financialYear: input.financialYear,
    }),
  );
}

export async function removeLabourAttendanceRow(companySlug: string, rowId: string) {
  const { company } = await requireCompany(companySlug);
  const { deleteLabourAttendanceRow } = await import("@/modules/labourAttendance/services");
  return deleteLabourAttendanceRow({ companyId: company.id, rowId });
}

/** Work Expenditure labour payment sheet (client Labour Payment format) */
export async function loadLabourPaymentBook(
  companySlug: string,
  monthKey: string,
  track: string,
  nameOfWork?: string,
  opts?: {
    syncFromAttendance?: boolean;
    departmentName?: string;
    location?: string;
    companyAddress?: string;
    remarks?: string;
    financialYear?: string | null;
  },
) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const fy = isFinancialYear(opts?.financialYear) ? opts!.financialYear! : null;
  const { listLabourPayments, syncLabourPaymentsFromAttendance, DEFAULT_ADDRESS } = await import(
    "@/modules/labourPayment/services"
  );
  if (opts?.syncFromAttendance) {
    const data = await syncLabourPaymentsFromAttendance({
      companyId: company.id,
      track,
      monthKey,
      nameOfWork,
      departmentName: opts.departmentName,
      location: opts.location,
      companyAddress: opts.companyAddress,
      remarks: opts.remarks,
      financialYear: fy,
    });
    return toClientJson({
      ...data,
      companyName: company.legalName || company.shortName,
      defaultAddress: DEFAULT_ADDRESS,
    });
  }

  const data = await listLabourPayments({
    companyId: company.id,
    track,
    monthKey,
    nameOfWork,
    financialYear: fy,
  });
  const { listLabourAttendance } = await import("@/modules/labourAttendance/services");
  const attendance = await listLabourAttendance({
    companyId: company.id,
    track,
    monthKey,
    nameOfWork,
    financialYear: fy,
  });
  const attendancePeople = (attendance.rows || [])
    .filter((r) => String(r.fullName || "").trim())
    .map((person) => ({
      fullName: String(person.fullName || "").trim(),
      designation: String(person.designation || "").trim(),
      workingDays: Number(person.totalWorkingDay || person.presentDays || 0),
      ratePerDay: Number(person.wagePerDay || 0),
      nameOfWork: String(person.nameOfWork || "").trim(),
      departmentName: String(person.departmentName || "").trim(),
      location: String(person.location || "").trim(),
    }));
  return toClientJson({
    ...data,
    attendancePeople,
    companyName: company.legalName || company.shortName,
    defaultAddress: DEFAULT_ADDRESS,
  });
}

export async function listLabourPaymentSheetsAction(
  companySlug: string,
  track: string,
  financialYear?: string | null,
) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const { listLabourPaymentSheets } = await import("@/modules/labourPayment/services");
  const fy = isFinancialYear(financialYear) ? financialYear : null;
  return toClientJson(
    await listLabourPaymentSheets({ companyId: company.id, track, financialYear: fy }),
  );
}

export async function renameLabourPaymentSheetAction(
  companySlug: string,
  input: {
    track: string;
    monthKey: string;
    fromNameOfWork: string;
    toNameOfWork: string;
    financialYear?: string | null;
  },
) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const { renameLabourPaymentSheet } = await import("@/modules/labourPayment/services");
  const fy = isFinancialYear(input.financialYear) ? input.financialYear : null;
  return renameLabourPaymentSheet({
    companyId: company.id,
    track: input.track,
    monthKey: input.monthKey,
    fromNameOfWork: input.fromNameOfWork,
    toNameOfWork: input.toNameOfWork,
    financialYear: fy,
  });
}

export async function saveLabourPaymentLineAction(
  companySlug: string,
  input: {
    id?: string | null;
    track: string;
    monthKey: string;
    nameOfWork?: string;
    departmentName?: string;
    location?: string;
    remarks?: string;
    companyAddress?: string;
    personNo?: number;
    fullName: string;
    designation?: string;
    fromDate?: string;
    toDate?: string;
    workingDays?: number | string;
    ratePerDay?: number | string;
    paymentDate?: string;
    actualPayment?: number | string;
    payingThrough?: string;
    paymentMode?: string;
    sortOrder?: number;
    financialYear?: string | null;
  },
) {
  const { company } = await requireCompany(companySlug);
  const { saveLabourPaymentLine } = await import("@/modules/labourPayment/services");
  return toClientJson(
    await saveLabourPaymentLine({
      companyId: company.id,
      ...input,
    }),
  );
}

export async function removeLabourPaymentLine(companySlug: string, id: string) {
  const { company } = await requireCompany(companySlug);
  const { deleteLabourPaymentLine } = await import("@/modules/labourPayment/services");
  return deleteLabourPaymentLine({ companyId: company.id, id });
}

export async function loadProgressBook(companySlug: string, financialYear?: string | null) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const { listWorkProgressReports } = await import("@/modules/workProgress/services");
  const fy = isFinancialYear(financialYear) ? financialYear : null;
  const reports = await listWorkProgressReports(company.id, fy);
  return toClientJson({
    company: { legalName: company.legalName, shortName: company.shortName, slug: company.slug },
    reports,
  });
}

export async function loadCrmBook(companySlug: string, financialYear?: string | null) {
  const { company } = await requireCompany(companySlug);
  const { isFinancialYear } = await import("@/lib/financialYear");
  const fy = isFinancialYear(financialYear) ? financialYear : null;
  const contracts = await prisma.contract.findMany({
    where: {
      companyId: company.id,
      deletedAt: null,
      ...(fy ? { financialYear: fy } : {}),
    },
    include: {
      _count: {
        select: { invoices: { where: { deletedAt: null } }, purchases: { where: { deletedAt: null } } },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  const sites = await loadDutySites(company.id);
  return toClientJson({
    company: { legalName: company.legalName, shortName: company.shortName, slug: company.slug },
    contracts,
    sites,
  });
}

export async function loadClientDetailsBook(companySlug: string) {
  const { company } = await requireCompany(companySlug);
  const { listClientDetails } = await import("@/modules/clientDetails/services");
  const rows = await listClientDetails(company.id);
  return toClientJson({
    company: {
      id: company.id,
      slug: company.slug,
      legalName: company.legalName,
      shortName: company.shortName,
    },
    rows,
  });
}

export async function loadPhoneBook(companySlug: string, opts: { tab?: string; search?: string } = {}) {
  const { user, company } = await requireCompany(companySlug);
  const { listPhoneBook } = await import("@/modules/phoneBook/services");
  const { rows, tabs } = await listPhoneBook(company.id, user.role, opts);
  return toClientJson({
    company: {
      id: company.id,
      slug: company.slug,
      legalName: company.legalName,
      shortName: company.shortName,
    },
    rows,
    tabs,
  });
}

export async function loadSubContractsBook(companySlug: string, opts?: { activeOnly?: boolean }) {
  const { company } = await requireCompany(companySlug);
  const { listSubContracts } = await import("@/modules/subContracts/services");
  const rows = await listSubContracts(company.id, { activeOnly: opts?.activeOnly });
  return toClientJson({
    company: {
      id: company.id,
      slug: company.slug,
      legalName: company.legalName,
      shortName: company.shortName,
    },
    rows,
  });
}

export async function loadDashboard(companySlug: string) {
  const { company } = await requireCompany(companySlug);
  const [
    applicantGroups,
    employeeGroups,
    contractRows,
    invoiceAgg,
    purchaseAgg,
    ledgerRows,
    latestApplicants,
    latestContracts,
  ] = await Promise.all([
    prisma.applicant.groupBy({
      by: ["status"],
      where: { companyId: company.id, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.employee.groupBy({
      by: ["status"],
      where: { companyId: company.id, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.contract.findMany({
      where: { companyId: company.id, deletedAt: null },
      select: { emdAmount: true, pgAmount: true },
    }),
    prisma.invoice.aggregate({
      where: { companyId: company.id, deletedAt: null },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.purchase.aggregate({
      where: { companyId: company.id, deletedAt: null },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.ledgerEntry.findMany({
      where: { companyId: company.id },
      select: { creditAmount: true, debitAmount: true },
    }),
    prisma.applicant.findMany({
      where: { companyId: company.id, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        status: true,
        createdAt: true,
        jobRole: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.contract.findMany({
      where: { companyId: company.id, deletedAt: null },
      select: { id: true, clientName: true, workName: true, agreementNo: true, workStatus: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const n = (v: unknown) => Number(v || 0);
  const applicantCounts = { total: 0, NEW: 0, SHORTLISTED: 0, APPROVED: 0, REJECTED: 0 };
  for (const row of applicantGroups) {
    applicantCounts.total += row._count._all;
    applicantCounts[row.status] = row._count._all;
  }
  const employeeCounts = { total: 0, ACTIVE: 0, TERMINATED: 0 };
  for (const row of employeeGroups) {
    employeeCounts.total += row._count._all;
    employeeCounts[row.status] = row._count._all;
  }
  const credit = ledgerRows.reduce((sum, e) => sum + n(e.creditAmount), 0);
  const debit = ledgerRows.reduce((sum, e) => sum + n(e.debitAmount), 0);

  return toClientJson({
    company: { shortName: company.shortName, legalName: company.legalName, slug: company.slug },
    summary: {
      applicants: applicantCounts,
      employees: employeeCounts,
      contracts: contractRows.length,
      emd: { count: contractRows.filter((c) => n(c.emdAmount) > 0).length, amount: contractRows.reduce((s, c) => s + n(c.emdAmount), 0) },
      pg: { count: contractRows.filter((c) => n(c.pgAmount) > 0).length, amount: contractRows.reduce((s, c) => s + n(c.pgAmount), 0) },
      invoices: { count: invoiceAgg._count._all, billed: n(invoiceAgg._sum.totalAmount) },
      purchases: { count: purchaseAgg._count._all, spent: n(purchaseAgg._sum.amount) },
      ledger: { credit, debit, balance: credit - debit },
    },
    applicants: latestApplicants,
    contracts: latestContracts,
  });
}

export async function loadCompanyReports(companySlug: string) {
  const { company } = await requireCompany(companySlug);

  const monthKey = new Date().toISOString().slice(0, 7);
  const [applicants, employees, contracts, invoices, purchases, ledger, attendance] = await Promise.all([
    prisma.applicant.findMany({
      where: { companyId: company.id, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        mobile: true,
        status: true,
        createdAt: true,
        jobRole: { select: { name: true } },
        roleCategory: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.employee.findMany({
      where: { companyId: company.id, deletedAt: null },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        mobile: true,
        status: true,
        basicRate: true,
        divisorDays: true,
        joiningDate: true,
        jobRole: { select: { name: true } },
        roleCategory: { select: { name: true } },
        site: { select: { name: true } },
      },
      orderBy: { employeeCode: "asc" },
      take: 500,
    }),
    prisma.contract.findMany({
      where: { companyId: company.id, deletedAt: null },
      orderBy: { createdAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { companyId: company.id, deletedAt: null },
      include: { contract: { select: { clientName: true, agreementNo: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.purchase.findMany({
      where: { companyId: company.id, deletedAt: null },
      include: { contract: { select: { clientName: true } } },
      orderBy: { purchaseDate: "asc" },
    }),
    prisma.$queryRaw<any[]>`
      SELECT id, entry_date AS "entryDate", narration, voucher_number AS "voucherNumber",
             debit_amount AS "debitAmount", credit_amount AS "creditAmount", category,
             payment_mode AS "paymentMode", cheque_no AS "chequeNo"
      FROM ledger_entries
      WHERE company_id = ${company.id}
      ORDER BY entry_date DESC
    `,
    getMonthlyAttendanceSummary({ companyId: company.id, monthKey }),
  ]);

  const n = (v: unknown) => Number(v || 0);
  const applicantCounts = {
    total: applicants.filter((a) => a.status !== "DRAFT").length,
    DRAFT: applicants.filter((a) => a.status === "DRAFT").length,
    NEW: applicants.filter((a) => a.status === "NEW").length,
    SHORTLISTED: applicants.filter((a) => a.status === "SHORTLISTED").length,
    APPROVED: applicants.filter((a) => a.status === "APPROVED").length,
    REJECTED: applicants.filter((a) => a.status === "REJECTED").length,
  };
  const employeeCounts = {
    total: employees.length,
    ACTIVE: employees.filter((e) => e.status === "ACTIVE").length,
    TERMINATED: employees.filter((e) => e.status === "TERMINATED").length,
  };
  const emdAmount = contracts.reduce((sum, c) => sum + n(c.emdAmount), 0);
  const pgAmount = contracts.reduce((sum, c) => sum + n(c.pgAmount), 0);
  const billed = invoices.reduce((sum, inv) => sum + n(inv.totalAmount), 0);
  const spent = purchases.reduce((sum, p) => sum + n(p.amount), 0);
  const credit = ledger.reduce((sum, e) => sum + n(e.creditAmount), 0);
  const debit = ledger.reduce((sum, e) => sum + n(e.debitAmount), 0);

  return toClientJson({
    company: {
      shortName: company.shortName,
      legalName: company.legalName,
      slug: company.slug,
    },
    generatedAt: new Date().toISOString(),
    summary: {
      applicants: applicantCounts,
      employees: employeeCounts,
      contracts: contracts.length,
      emd: { count: contracts.filter((c) => n(c.emdAmount) > 0).length, amount: emdAmount },
      pg: { count: contracts.filter((c) => n(c.pgAmount) > 0).length, amount: pgAmount },
      invoices: { count: invoices.length, billed },
      purchases: { count: purchases.length, spent },
      ledger: { credit, debit, balance: credit - debit },
      attendance: {
        monthKey: attendance.monthKey,
        employees: attendance.rows.length,
        present: attendance.rows.reduce((sum, row) => sum + row.presentDays, 0),
        payable: attendance.rows.reduce((sum, row) => sum + row.payableDays, 0),
        wages: attendance.rows.reduce((sum, row) => sum + row.estimatedGrossWages, 0),
      },
    },
    applicants,
    employees,
    contracts,
    invoices,
    purchases,
    ledger,
    attendance,
  });
}

function revealFormAadhaar(formData: unknown, aadhaarDisplay: string) {
  if (!formData || typeof formData !== "object" || Array.isArray(formData)) return {};
  const copy = { ...(formData as Record<string, unknown>) };
  if (aadhaarDisplay) copy.aadhaar = aadhaarDisplay;
  return copy;
}

export async function loadReportPerson(
  companySlug: string,
  kind: "applicant" | "employee",
  id: string,
) {
  const { company } = await requireCompany(companySlug);

  if (kind === "applicant") {
    await ensurePeople(company.id);
    const applicant = await prisma.applicant.findFirst({
      where: { id, companyId: company.id, deletedAt: null },
      include: {
        jobRole: { select: { name: true } },
        roleCategory: { select: { name: true } },
        employee: { select: { id: true, employeeCode: true } },
        person: { select: { aadhaarEncrypted: true, aadhaarLast4: true } },
      },
    });
    if (!applicant) throw new Error("Applicant not found in this company.");

    const { aadhaarEncrypted, aadhaarHash: _aadhaarHash, person, ...safe } = applicant;
    const aadhaarDisplay = aadhaarDisplayOf({ person, aadhaarEncrypted, aadhaarLast4: applicant.aadhaarLast4 });
    return toClientJson({
      kind: "applicant" as const,
      ...safe,
      formData: revealFormAadhaar(applicant.formData, aadhaarDisplay),
      aadhaarDisplay,
    });
  }

  await ensurePeople(company.id);
  const employee = await prisma.employee.findFirst({
    where: { id, companyId: company.id, deletedAt: null },
    include: {
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      site: { select: { name: true } },
      subContract: { select: { id: true, name: true } },
      documents: true,
      person: { select: { aadhaarEncrypted: true, aadhaarLast4: true } },
      applicant: {
        select: {
          formData: true,
          documents: true,
          email: true,
          fatherOrHusband: true,
          dateOfBirth: true,
          gender: true,
          presentAddress: true,
          permanentAddress: true,
          armsLicenseNo: true,
          exServiceNo: true,
          pvcStatus: true,
        },
      },
    },
  });
  if (!employee) throw new Error("Employee not found in this company.");

  const { aadhaarEncrypted, aadhaarHash: _aadhaarHash, person, kind: employeeKind, ...safe } = employee;
  const aadhaarDisplay = aadhaarDisplayOf({ person, aadhaarEncrypted, aadhaarLast4: employee.aadhaarLast4 });
  return toClientJson({
    ...safe,
    employeeKind,
    kind: "employee" as const,
    email: employee.email || employee.applicant?.email,
    fatherOrHusband: employee.fatherOrHusband || employee.applicant?.fatherOrHusband,
    dateOfBirth: employee.dateOfBirth || employee.applicant?.dateOfBirth,
    gender: employee.gender || employee.applicant?.gender,
    presentAddress: employee.presentAddress || employee.applicant?.presentAddress,
    permanentAddress: employee.permanentAddress || employee.applicant?.permanentAddress,
    exServiceNo: employee.applicant?.exServiceNo,
    armsLicenseNo: employee.applicant?.armsLicenseNo,
    pvcStatus: employee.applicant?.pvcStatus,
    formData: revealFormAadhaar(employee.applicant?.formData, aadhaarDisplay),
    applicantDocuments: employee.applicant?.documents || [],
    aadhaarDisplay,
  });
}

/** Every employee of the company, including those who have left. */
export async function loadExperienceCertificateBook(companySlug: string, search?: string) {
  const { company } = await requireCompany(companySlug);
  const q = search?.trim();
  const rows = await prisma.employee.findMany({
    where: {
      companyId: company.id,
      ...(q
        ? {
            AND: [
              {
                OR: [
                  { fullName: { contains: q, mode: "insensitive" as const } },
                  { employeeCode: { contains: q, mode: "insensitive" as const } },
                  { mobile: { contains: q } },
                ],
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      mobile: true,
      status: true,
      deletedAt: true,
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      site: { select: { name: true } },
    },
    orderBy: [{ employeeCode: "asc" }],
    take: 500,
  });
  return toClientJson({ rows });
}

async function requireCertificateEmployee(companySlug: string, employeeId: string) {
  const { company } = await requireCompany(companySlug);
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: company.id },
    include: {
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      site: { select: { name: true } },
      applicant: {
        select: {
          formData: true,
          fatherOrHusband: true,
          gender: true,
          presentAddress: true,
          permanentAddress: true,
        },
      },
    },
  });
  if (!employee) throw new Error("Employee not found in this company.");
  return { companyId: company.id, employee };
}

export async function loadExperienceCertificate(companySlug: string, employeeId: string) {
  const { companyId, employee } = await requireCertificateEmployee(companySlug, employeeId);
  const saved = await prisma.experienceCertificate.findFirst({
    where: { companyId, employeeId: employee.id },
    select: { draft: true },
  });
  return toClientJson({ person: employee, draft: saved?.draft ?? null });
}

export async function saveExperienceCertificate(companySlug: string, employeeId: string, draft: unknown) {
  const { companyId, employee } = await requireCertificateEmployee(companySlug, employeeId);
  const clean = sanitizeExperienceCertificateDraft(draft, defaultExperienceCertificateDraft(employee));
  await prisma.experienceCertificate.upsert({
    where: { employeeId: employee.id },
    create: { companyId, employeeId: employee.id, draft: clean },
    update: { draft: clean },
  });
  return { success: true };
}

const OFFICE_EMPLOYEE_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  mobile: true,
  status: true,
  joiningDate: true,
  jobRole: { select: { name: true } },
  roleCategory: { select: { name: true } },
  site: { select: { name: true } },
} as const;

/** Office Management register: only people made employees as "Office Employee". */
export async function loadOfficeEmployeeBook(companySlug: string, search?: string) {
  const { company } = await requireCompany(companySlug);
  const q = search?.trim();
  const rows = await prisma.employee.findMany({
    where: {
      companyId: company.id,
      deletedAt: null,
      employmentCategory: "OFFICE_EMPLOYEE",
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" as const } },
              { employeeCode: { contains: q, mode: "insensitive" as const } },
              { mobile: { contains: q } },
            ],
          }
        : {}),
    },
    select: OFFICE_EMPLOYEE_SELECT,
    orderBy: { employeeCode: "asc" },
    take: 500,
  });
  return toClientJson({ rows });
}

export async function createClientInvoice(companySlug: string, body: any) {
  const { company } = await requireCompany(companySlug);
  const { createWageInvoice } = await import("@/modules/invoices/services");
  const invoice = await createWageInvoice(company.id, body);
  return toClientJson(invoice);
}
