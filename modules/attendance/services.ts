import { prisma, getTenantPrisma } from "../../lib/db/index.ts";
import { AttendanceStatus, EmploymentCategory, Prisma, ShiftType } from "@prisma/client";
import {
  dayUnitsForAttendance,
  markToStatusAndUnits,
  statusToLabourMark,
} from "@/lib/attendanceMarks";

export interface AttendanceEntry {
  employeeId: string;
  siteId: string;
  nominalDate: string; // YYYY-MM-DD
  status: AttendanceStatus;
  shift?: ShiftType;
  overtimeHours?: number;
}

export async function bulkMarkAttendance({
  companyId,
  markedBy,
  entries,
}: {
  companyId: string;
  markedBy: string;
  entries: AttendanceEntry[];
}) {
  const tenantDb = getTenantPrisma(companyId);

  const monthKeys = [...new Set(entries.map((entry) => entry.nominalDate.slice(0, 7)))];
  for (const monthKey of monthKeys) {
    const isLocked = await tenantDb.monthLock.findUnique({
      where: { companyId_monthKey: { companyId, monthKey } },
    });
    if (isLocked) {
      throw new Error(`Month ${monthKey} is locked. Attendance cannot be modified.`);
    }
  }

  // Atomic batch upsert
  const results = await prisma.$transaction(
    entries.map((entry) => {
      const dateObj = new Date(`${entry.nominalDate}T00:00:00.000Z`);
      return prisma.attendance.upsert({
        where: {
          companyId_employeeId_nominalDate: {
            companyId,
            employeeId: entry.employeeId,
            nominalDate: dateObj,
          },
        },
        update: {
          siteId: entry.siteId,
          status: entry.status,
          shift: entry.shift || ShiftType.DAY_8H,
          overtimeHours: new Prisma.Decimal(entry.overtimeHours || 0),
          markedBy,
          updatedAt: new Date(),
        },
        create: {
          companyId,
          employeeId: entry.employeeId,
          siteId: entry.siteId,
          nominalDate: dateObj,
          status: entry.status,
          shift: entry.shift || ShiftType.DAY_8H,
          overtimeHours: new Prisma.Decimal(entry.overtimeHours || 0),
          markedBy,
        },
      });
    })
  );

  return { success: true, recordsUpdated: results.length };
}

export async function getMonthlyAttendanceSummary({
  companyId,
  monthKey, // "YYYY-MM"
  siteId,
  employmentCategory,
}: {
  companyId: string;
  monthKey: string;
  siteId?: string;
  employmentCategory?: EmploymentCategory;
}) {
  const tenantDb = getTenantPrisma(companyId);

  const [year, month] = monthKey.split("-").map(Number);
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 1));

  const where: any = {
    deletedAt: null,
  };
  if (siteId) where.siteId = siteId;
  if (employmentCategory) where.employmentCategory = employmentCategory;

  const employees = await tenantDb.employee.findMany({
    where,
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      siteId: true,
      divisorDays: true,
      basicRate: true,
      uan: true,
      esicNo: true,
      site: { select: { name: true } },
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      attendances: {
        where: {
          nominalDate: { gte: startDate, lt: endDate },
        },
        select: { status: true, overtimeHours: true, nominalDate: true },
      },
    },
    orderBy: { employeeCode: "asc" },
  });

  const summary = employees.map((emp) => {
    let presentDays = 0;
    let halfDays = 0;
    let leaveDays = 0;
    let weekOffDays = 0;
    let payableDays = 0;
    let totalOvertimeHours = 0;
    let absentDays = 0;

    const marks: Record<string, AttendanceStatus> = {};
    const markCodes: Record<string, string> = {};
    const dayUnits: Record<string, number> = {};

    for (const att of emp.attendances) {
      const day = String(new Date(att.nominalDate).getUTCDate());
      const ot = Number(att.overtimeHours || 0);
      const units = dayUnitsForAttendance(att.status, ot);
      marks[day] = att.status;
      markCodes[day] = statusToLabourMark(att.status, ot);
      dayUnits[day] = units;
      totalOvertimeHours += ot;

      if (att.status === AttendanceStatus.ABSENT) {
        absentDays += 1;
        continue;
      }
      payableDays += units;
      if (att.status === AttendanceStatus.HALF_DAY) halfDays += 0.5;
      else if (att.status === AttendanceStatus.LEAVE) leaveDays += 1;
      else if (att.status === AttendanceStatus.WEEK_OFF) weekOffDays += 1;
      else if (att.status === AttendanceStatus.PRESENT) presentDays += units;
    }

    const divisor = emp.divisorDays || 26;
    const ratePerDay = emp.basicRate ? Number(emp.basicRate) / divisor : 0;
    const grossWages = Math.round(payableDays * ratePerDay);

    return {
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      siteId: emp.siteId,
      siteName: emp.site?.name || "Unassigned",
      jobRole: emp.jobRole.name,
      designation: emp.roleCategory?.name || emp.jobRole.name,
      uan: emp.uan || "",
      esicNo: emp.esicNo || "",
      presentDays,
      halfDays,
      absentDays,
      leaveDays,
      weekOffDays,
      payableDays,
      totalOvertimeHours,
      divisorDays: divisor,
      basicRate: emp.basicRate ? Number(emp.basicRate) : null,
      ratePerDay: Number(ratePerDay.toFixed(2)),
      estimatedGrossWages: grossWages,
      marks,
      markCodes,
      dayUnits,
    };
  });

  const lock = await tenantDb.monthLock.findUnique({
    where: { companyId_monthKey: { companyId, monthKey } },
  });

  return {
    monthKey,
    daysInMonth: new Date(Date.UTC(year, month, 0)).getUTCDate(),
    locked: Boolean(lock),
    rows: summary,
  };
}

export async function setAttendanceDay({
  companyId,
  markedBy,
  employeeId,
  siteId,
  nominalDate,
  status,
  mark,
  overtimeHours,
}: {
  companyId: string;
  markedBy: string;
  employeeId: string;
  siteId?: string | null;
  nominalDate: string;
  status?: AttendanceStatus | null;
  /** Labour sheet mark: P, P/0.5, P/1.5, P/2, A — overrides status when set. */
  mark?: string | null;
  overtimeHours?: number;
}) {
  const monthKey = nominalDate.slice(0, 7);
  const locked = await prisma.monthLock.findUnique({
    where: { companyId_monthKey: { companyId, monthKey } },
  });
  if (locked) throw new Error(`Month ${monthKey} is locked. Attendance cannot be modified.`);

  const dateObj = new Date(`${nominalDate}T00:00:00.000Z`);
  let resolvedSiteId = siteId || null;
  if (!resolvedSiteId) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId, deletedAt: null },
      select: { siteId: true },
    });
    if (!employee) throw new Error("Employee not found in this company.");
    resolvedSiteId = employee.siteId;
  }
  if (!resolvedSiteId) throw new Error("Assign a site before marking attendance.");

  let nextStatus: AttendanceStatus | null =
    status === undefined ? null : status;
  let nextOt = Number(overtimeHours || 0);
  if (mark !== undefined) {
    const mapped = markToStatusAndUnits(mark);
    nextStatus = mapped.status;
    nextOt = mapped.overtimeHours;
  }

  if (!nextStatus) {
    await prisma.attendance.deleteMany({
      where: { companyId, employeeId, nominalDate: dateObj },
    });
    return { success: true, cleared: true };
  }

  await prisma.attendance.upsert({
    where: {
      companyId_employeeId_nominalDate: { companyId, employeeId, nominalDate: dateObj },
    },
    update: {
      siteId: resolvedSiteId,
      status: nextStatus,
      overtimeHours: new Prisma.Decimal(nextOt),
      markedBy,
    },
    create: {
      companyId,
      employeeId,
      siteId: resolvedSiteId,
      nominalDate: dateObj,
      status: nextStatus,
      overtimeHours: new Prisma.Decimal(nextOt),
      markedBy,
    },
  });

  return { success: true, cleared: false };
}

export async function fillWorkingDays({
  companyId,
  markedBy,
  monthKey,
  throughDay,
  employmentCategory,
}: {
  companyId: string;
  markedBy: string;
  monthKey: string;
  throughDay?: number;
  /** When set, only employees of this category are filled. */
  employmentCategory?: EmploymentCategory;
}) {
  const locked = await prisma.monthLock.findUnique({
    where: { companyId_monthKey: { companyId, monthKey } },
  });
  if (locked) throw new Error(`Month ${monthKey} is locked. Attendance cannot be modified.`);

  const [year, month] = monthKey.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const endDay = Math.min(throughDay || lastDay, lastDay);
  const employees = await prisma.employee.findMany({
    where: {
      companyId,
      deletedAt: null,
      siteId: { not: null },
      ...(employmentCategory ? { employmentCategory } : {}),
    },
    select: { id: true, siteId: true },
  });

  const entries: AttendanceEntry[] = [];
  for (const employee of employees) {
    for (let day = 1; day <= endDay; day += 1) {
      const date = `${monthKey}-${String(day).padStart(2, "0")}`;
      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      entries.push({
        employeeId: employee.id,
        siteId: employee.siteId as string,
        nominalDate: date,
        status: weekday === 0 ? AttendanceStatus.WEEK_OFF : AttendanceStatus.PRESENT,
      });
    }
  }

  if (entries.length === 0) throw new Error("No site-assigned employees to fill.");
  return bulkMarkAttendance({ companyId, markedBy, entries });
}

export async function lockMonthAttendance({
  companyId,
  monthKey,
  lockedBy,
}: {
  companyId: string;
  monthKey: string;
  lockedBy: string;
}) {
  const tenantDb = getTenantPrisma(companyId);

  const existing = await tenantDb.monthLock.findUnique({
    where: { companyId_monthKey: { companyId, monthKey } },
  });
  if (existing) throw new Error(`Month ${monthKey} is already locked.`);

  const lock = await prisma.monthLock.create({
    data: {
      companyId,
      monthKey,
      lockedBy,
    },
  });

  await prisma.auditLog.create({
    data: {
      companyId,
      entityType: "MONTH_LOCK",
      entityId: lock.id,
      action: "LOCK_MONTH",
      newValue: { monthKey, lockedBy },
    },
  });

  return lock;
}
