import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  dayUnitsForAttendance,
  markToStatusAndUnits,
} from "@/lib/attendanceMarks";
import { financialYearFromMonthKey, resolveFinancialYear } from "@/lib/financialYear";

export type LabourMarks = Record<string, string>;
export type LabourDayJobs = Record<string, string>;

function asStringMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [day, text] of Object.entries(value as Record<string, unknown>)) {
    if (typeof text === "string" && text.trim()) out[day] = text.trim();
  }
  return out;
}

function parseWage(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function totalsFromMarks(markCodes: LabourMarks) {
  let presentDays = 0;
  let absentDays = 0;
  let payableDays = 0;
  for (const code of Object.values(markCodes)) {
    const mapped = markToStatusAndUnits(code);
    const units = dayUnitsForAttendance(mapped.status, mapped.overtimeHours);
    if (code === "A") {
      absentDays += 1;
      continue;
    }
    presentDays += units;
    payableDays += units;
  }
  return {
    presentDays,
    absentDays,
    payableDays,
    totalWorkingDay: presentDays,
    totalPresent: presentDays,
  };
}

function mapRow(row: {
  id: string;
  companyId: string;
  track: string;
  monthKey: string;
  nameOfWork: string;
  departmentName: string;
  location: string;
  fullName: string;
  designation: string;
  wagePerDay?: unknown;
  jobDescription?: string | null;
  dayJobs?: unknown;
  marks: unknown;
  sortOrder: number;
}) {
  const markCodes = asStringMap(row.marks);
  const dayJobs = asStringMap(row.dayJobs);
  const wage = parseWage(row.wagePerDay);
  return {
    id: row.id,
    companyId: row.companyId,
    track: row.track,
    monthKey: row.monthKey,
    nameOfWork: row.nameOfWork || "",
    departmentName: row.departmentName || "",
    location: row.location || "",
    fullName: row.fullName || "",
    designation: row.designation || "",
    wagePerDay: wage,
    jobDescription: row.jobDescription || "",
    dayJobs,
    markCodes,
    sortOrder: row.sortOrder || 0,
    ...totalsFromMarks(markCodes),
  };
}

function daysInMonthKey(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function rowFields(input: {
  track: string;
  monthKey: string;
  nameOfWork?: string;
  departmentName?: string;
  location?: string;
  fullName: string;
  designation?: string;
  wagePerDay?: number | string | null;
  jobDescription?: string;
}) {
  const wage = parseWage(input.wagePerDay);
  return {
    track: input.track,
    monthKey: input.monthKey,
    nameOfWork: String(input.nameOfWork || "").trim(),
    departmentName: String(input.departmentName || "").trim(),
    location: String(input.location || "").trim(),
    fullName: String(input.fullName || "").trim(),
    designation: String(input.designation || "").trim(),
    wagePerDay: wage == null ? null : new Prisma.Decimal(wage),
    jobDescription: String(input.jobDescription || "").trim(),
  };
}

export async function listLabourAttendance({
  companyId,
  track,
  monthKey,
  nameOfWork,
  financialYear,
}: {
  companyId: string;
  track: string;
  monthKey: string;
  nameOfWork?: string;
  financialYear?: string | null;
}) {
  const where: {
    companyId: string;
    track: string;
    monthKey: string;
    deletedAt: null;
    nameOfWork?: string;
    financialYear?: string;
  } = {
    companyId,
    track,
    monthKey,
    deletedAt: null,
  };
  const work = String(nameOfWork || "").trim();
  if (work) where.nameOfWork = work;
  if (financialYear) where.financialYear = financialYear;

  const rows = await prisma.labourAttendanceRow.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return {
    monthKey,
    daysInMonth: daysInMonthKey(monthKey),
    locked: false,
    rows: rows.map(mapRow),
  };
}

/**
 * Attendance people for a payment sheet work:
 * - same track + month
 * - nameOfWork matches (case-insensitive), OR blank (not yet assigned to a work)
 */
export async function listLabourAttendanceForPaymentSync({
  companyId,
  track,
  monthKey,
  nameOfWork,
}: {
  companyId: string;
  track: string;
  monthKey: string;
  nameOfWork: string;
}) {
  const work = String(nameOfWork || "").trim();
  const workKey = work.toLowerCase();
  const rows = await prisma.labourAttendanceRow.findMany({
    where: { companyId, track, monthKey, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  const matched = rows.filter((row) => {
    const rowWork = String(row.nameOfWork || "").trim();
    if (!rowWork) return true;
    return rowWork.toLowerCase() === workKey;
  });

  return {
    monthKey,
    daysInMonth: daysInMonthKey(monthKey),
    locked: false,
    rows: matched.map(mapRow),
  };
}

/** Stamp blank attendance nameOfWork when pulled into a payment work. */
export async function assignAttendanceNameOfWork({
  companyId,
  track,
  monthKey,
  nameOfWork,
  fullNames,
}: {
  companyId: string;
  track: string;
  monthKey: string;
  nameOfWork: string;
  fullNames: string[];
}) {
  const work = String(nameOfWork || "").trim();
  if (!work || !fullNames.length) return;
  const names = fullNames.map((n) => String(n || "").trim()).filter(Boolean);
  if (!names.length) return;

  const nameKeys = new Set(names.map((n) => n.toLowerCase()));
  const rows = await prisma.labourAttendanceRow.findMany({
    where: {
      companyId,
      track,
      monthKey,
      deletedAt: null,
      nameOfWork: "",
    },
    select: { id: true, fullName: true },
  });
  const ids = rows
    .filter((row) => nameKeys.has(String(row.fullName || "").trim().toLowerCase()))
    .map((row) => row.id);
  if (!ids.length) return;
  await prisma.labourAttendanceRow.updateMany({
    where: { id: { in: ids } },
    data: { nameOfWork: work },
  });
}

export async function saveLabourAttendanceMark({
  companyId,
  rowId,
  track,
  monthKey,
  nameOfWork,
  departmentName,
  location,
  jobDescription,
  fullName,
  designation,
  wagePerDay,
  day,
  mark,
  sortOrder,
  financialYear,
}: {
  companyId: string;
  rowId?: string | null;
  track: string;
  monthKey: string;
  nameOfWork?: string;
  departmentName?: string;
  location?: string;
  /** Job description for this day (UPDATE format). */
  jobDescription?: string;
  fullName: string;
  designation?: string;
  wagePerDay?: number | string | null;
  day: number;
  mark: string | null;
  sortOrder?: number;
  financialYear?: string | null;
}) {
  const name = String(fullName || "").trim();
  if (!name) throw new Error("Enter the employee name first.");
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new Error("Choose a valid month.");
  }
  const dayNum = Number(day);
  const maxDay = daysInMonthKey(monthKey);
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > maxDay) {
    throw new Error("Invalid day for this month.");
  }

  const dayKey = String(dayNum);
  const nextMark = String(mark || "").trim();
  const dayJob = String(jobDescription || "").trim();
  // Day mark save must not overwrite the person/month Job Description column.
  const baseFields = {
    track,
    monthKey,
    nameOfWork: String(nameOfWork || "").trim(),
    departmentName: String(departmentName || "").trim(),
    location: String(location || "").trim(),
    fullName: name,
    designation: String(designation || "").trim(),
    wagePerDay: (() => {
      const wage = parseWage(wagePerDay);
      return wage == null ? null : new Prisma.Decimal(wage);
    })(),
  };
  const openFy = resolveFinancialYear(financialYear || financialYearFromMonthKey(monthKey));

  if (rowId) {
    const existing = await prisma.labourAttendanceRow.findFirst({
      where: { id: rowId, companyId, deletedAt: null },
    });
    if (!existing) throw new Error("Attendance row not found.");

    const markCodes = asStringMap(existing.marks);
    const dayJobs = asStringMap(existing.dayJobs);
    if (nextMark) markCodes[dayKey] = nextMark;
    else delete markCodes[dayKey];
    if (dayJob) dayJobs[dayKey] = dayJob;
    else delete dayJobs[dayKey];

    const row = await prisma.labourAttendanceRow.update({
      where: { id: rowId },
      data: {
        ...baseFields,
        marks: markCodes,
        dayJobs,
        sortOrder: sortOrder ?? existing.sortOrder,
      },
    });
    return mapRow(row);
  }

  const markCodes: LabourMarks = {};
  const dayJobs: LabourDayJobs = {};
  if (nextMark) markCodes[dayKey] = nextMark;
  if (dayJob) dayJobs[dayKey] = dayJob;

  const count = await prisma.labourAttendanceRow.count({
    where: { companyId, track, monthKey, deletedAt: null },
  });

  const row = await prisma.labourAttendanceRow.create({
    data: {
      companyId,
      ...baseFields,
      jobDescription: "",
      marks: markCodes,
      dayJobs,
      financialYear: openFy,
      sortOrder: sortOrder ?? count,
    },
  });
  return mapRow(row);
}

export async function saveLabourAttendanceRowMeta({
  companyId,
  rowId,
  track,
  monthKey,
  nameOfWork,
  departmentName,
  location,
  jobDescription,
  fullName,
  designation,
  wagePerDay,
  sortOrder,
  financialYear,
}: {
  companyId: string;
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
}) {
  const name = String(fullName || "").trim();
  if (!name) throw new Error("Enter the employee name first.");

  const fields = rowFields({
    track,
    monthKey,
    nameOfWork,
    departmentName,
    location,
    fullName: name,
    designation,
    wagePerDay,
    jobDescription,
  });
  const openFy = resolveFinancialYear(financialYear || financialYearFromMonthKey(monthKey));

  if (rowId) {
    const existing = await prisma.labourAttendanceRow.findFirst({
      where: { id: rowId, companyId, deletedAt: null },
    });
    if (!existing) throw new Error("Attendance row not found.");
    const row = await prisma.labourAttendanceRow.update({
      where: { id: rowId },
      data: {
        ...fields,
        sortOrder: sortOrder ?? existing.sortOrder,
      },
    });
    return mapRow(row);
  }

  const count = await prisma.labourAttendanceRow.count({
    where: { companyId, track, monthKey, deletedAt: null },
  });
  const row = await prisma.labourAttendanceRow.create({
    data: {
      companyId,
      ...fields,
      marks: {},
      dayJobs: {},
      financialYear: openFy,
      sortOrder: sortOrder ?? count,
    },
  });
  return mapRow(row);
}

export async function deleteLabourAttendanceRow({
  companyId,
  rowId,
}: {
  companyId: string;
  rowId: string;
}) {
  const existing = await prisma.labourAttendanceRow.findFirst({
    where: { id: rowId, companyId, deletedAt: null },
  });
  if (!existing) return { success: true };
  await prisma.labourAttendanceRow.update({
    where: { id: rowId },
    data: { deletedAt: new Date() },
  });
  return { success: true };
}

/** Rename Name Of Work on every saved row for a month sheet. */
export async function renameLabourAttendanceSheet({
  companyId,
  track,
  monthKey,
  fromNameOfWork,
  toNameOfWork,
  financialYear,
}: {
  companyId: string;
  track: string;
  monthKey: string;
  fromNameOfWork: string;
  toNameOfWork: string;
  financialYear?: string | null;
}) {
  const from = String(fromNameOfWork || "").trim();
  const to = String(toNameOfWork || "").trim();
  if (!from || !to || from === to) return { updated: 0 };
  const where: {
    companyId: string;
    track: string;
    monthKey: string;
    nameOfWork: string;
    deletedAt: null;
    financialYear?: string;
  } = {
    companyId,
    track,
    monthKey,
    nameOfWork: from,
    deletedAt: null,
  };
  if (financialYear) where.financialYear = financialYear;
  const result = await prisma.labourAttendanceRow.updateMany({
    where,
    data: { nameOfWork: to },
  });
  return { updated: result.count };
}

/** Saved attendance sheets (month + name of work) for purchase-style Edit openers. */
export async function listLabourAttendanceSheets({
  companyId,
  track,
  financialYear,
}: {
  companyId: string;
  track: string;
  financialYear?: string | null;
}) {
  const where: {
    companyId: string;
    track: string;
    deletedAt: null;
    financialYear?: string;
    NOT: { nameOfWork: string };
  } = {
    companyId,
    track,
    deletedAt: null,
    NOT: { nameOfWork: "" },
  };
  if (financialYear) where.financialYear = financialYear;

  const groups = await prisma.labourAttendanceRow.groupBy({
    by: ["monthKey", "nameOfWork"],
    where,
    _count: { _all: true },
    orderBy: [{ monthKey: "desc" }, { nameOfWork: "asc" }],
  });

  return groups.map((g) => ({
    key: `att:${g.monthKey}|${g.nameOfWork}`,
    monthKey: g.monthKey,
    nameOfWork: g.nameOfWork,
    lineCount: g._count._all,
  }));
}
