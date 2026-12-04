import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { financialYearFromMonthKey, resolveFinancialYear } from "@/lib/financialYear";
import { labourAmount, withRunningTotals } from "@/lib/labourPaymentMath";
import {
  assignAttendanceNameOfWork,
  listLabourAttendanceForPaymentSync,
} from "@/modules/labourAttendance/services";

export { withRunningTotals } from "@/lib/labourPaymentMath";

const DEFAULT_ADDRESS =
  "F-3/2, 3RD FLOOR, NABANIR APARTMENT, MOHISHGOTE-DHALIPARA, KRISHNAPUR, NEW TOWN, NORTH TWENTY FOUR PARGANAS, WEST BENGAL 700102";

function num(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function monthRange(monthKey: string) {
  const [y, m] = monthKey.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    from: `01-${pad(m)}-${y}`,
    to: `${pad(last)}-${pad(m)}-${y}`,
  };
}

function mapLine(row: any) {
  return {
    id: row.id,
    companyId: row.companyId,
    track: row.track,
    monthKey: row.monthKey,
    nameOfWork: row.nameOfWork || "",
    departmentName: row.departmentName || "",
    location: row.location || "",
    remarks: row.remarks || "",
    companyAddress: row.companyAddress || "",
    personNo: Number(row.personNo || 1),
    fullName: row.fullName || "",
    designation: row.designation || "",
    fromDate: row.fromDate || "",
    toDate: row.toDate || "",
    workingDays: num(row.workingDays),
    ratePerDay: num(row.ratePerDay),
    paymentDate: row.paymentDate || "",
    actualPayment: num(row.actualPayment),
    payingThrough: row.payingThrough || "",
    paymentMode: row.paymentMode || "",
    sortOrder: Number(row.sortOrder || 0),
    amount: labourAmount(num(row.workingDays), num(row.ratePerDay)),
  };
}

export async function listLabourPayments({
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
  } = { companyId, track, monthKey, deletedAt: null };
  const work = String(nameOfWork || "").trim();
  if (work) where.nameOfWork = work;
  if (financialYear) where.financialYear = financialYear;

  const rows = await prisma.labourPaymentLine.findMany({
    where,
    orderBy: [{ personNo: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return {
    monthKey,
    ...monthRange(monthKey),
    lines: withRunningTotals(rows.map(mapLine)),
  };
}

function personKey(name: unknown) {
  return String(name || "").trim().toLowerCase();
}

function lineHasPayment(line: { actualPayment?: unknown; paymentDate?: unknown }) {
  return num(line.actualPayment) > 0 || Boolean(String(line.paymentDate || "").trim());
}

export async function syncLabourPaymentsFromAttendance({
  companyId,
  track,
  monthKey,
  nameOfWork,
  departmentName,
  location,
  companyAddress,
  remarks,
  financialYear,
}: {
  companyId: string;
  track: string;
  monthKey: string;
  nameOfWork?: string;
  departmentName?: string;
  location?: string;
  companyAddress?: string;
  remarks?: string;
  financialYear?: string | null;
}) {
  const range = monthRange(monthKey);
  const work = String(nameOfWork || "").trim();
  const openFy = resolveFinancialYear(financialYear || financialYearFromMonthKey(monthKey));

  // Do not sync the whole track when Name Of Work is blank — that mixed every site's
  // attendance into one payment sheet (e.g. names that are not on the work you are viewing).
  if (!work) {
    const existing = await listLabourPayments({ companyId, track, monthKey, financialYear: openFy });
    return {
      monthKey,
      ...range,
      lines: existing.lines,
      attendancePeople: [] as Array<{
        fullName: string;
        designation: string;
        workingDays: number;
        ratePerDay: number;
        nameOfWork: string;
        departmentName: string;
        location: string;
      }>,
      syncSkipped: true as const,
    };
  }

  // Clear leftover unpaid rows created when Name Of Work was blank (mixed-site sync bug)
  await prisma.labourPaymentLine.updateMany({
    where: {
      companyId,
      track,
      monthKey,
      deletedAt: null,
      nameOfWork: "",
      actualPayment: 0,
      paymentDate: "",
    },
    data: { deletedAt: new Date() },
  });

  const existing = await listLabourPayments({
    companyId,
    track,
    monthKey,
    nameOfWork: work,
    financialYear: openFy,
  });
  // Also pick up payment rows still stamped with blank nameOfWork (older sync)
  const blankNamed = await listLabourPayments({
    companyId,
    track,
    monthKey,
    nameOfWork: "",
    financialYear: openFy,
  });
  const blankForMerge = blankNamed.lines.filter((line) => personKey(line.fullName));

  const attendance = await listLabourAttendanceForPaymentSync({
    companyId,
    track,
    monthKey,
    nameOfWork: work,
  });
  const people = (attendance.rows || []).filter((r) => String(r.fullName || "").trim());
  const attendancePeople = people.map((person) => ({
    fullName: String(person.fullName || "").trim(),
    designation: String(person.designation || "").trim(),
    workingDays: num(person.totalWorkingDay || person.presentDays),
    ratePerDay: num(person.wagePerDay),
    nameOfWork: String(person.nameOfWork || "").trim(),
    departmentName: String(person.departmentName || "").trim(),
    location: String(person.location || "").trim(),
  }));
  const attendanceNames = new Set(attendancePeople.map((p) => personKey(p.fullName)));

  // Move unpaid blank-nameOfWork payment rows for these attendance people onto this work
  const blankToClaim = blankForMerge.filter(
    (line) => attendanceNames.has(personKey(line.fullName)) && !lineHasPayment(line) && line.id,
  );
  if (blankToClaim.length) {
    await prisma.labourPaymentLine.updateMany({
      where: { id: { in: blankToClaim.map((line) => line.id) }, companyId, deletedAt: null },
      data: { nameOfWork: work },
    });
  }

  const afterClaim = blankToClaim.length
    ? await listLabourPayments({ companyId, track, monthKey, nameOfWork: work, financialYear: openFy })
    : existing;

  // Drop unpaid rows that are no longer on this work's attendance sheet
  const orphans = afterClaim.lines.filter(
    (line) => line.id && !attendanceNames.has(personKey(line.fullName)) && !lineHasPayment(line),
  );
  if (orphans.length) {
    await prisma.labourPaymentLine.updateMany({
      where: { id: { in: orphans.map((line) => line.id) }, companyId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  const kept = afterClaim.lines.filter((line) => !orphans.some((o) => o.id === line.id));
  const already = new Set(kept.map((line) => personKey(line.fullName)).filter(Boolean));
  const missing = people.filter((person) => !already.has(personKey(person.fullName)));

  // Lock blank attendance rows to this work so the next work sheet does not pull them again
  await assignAttendanceNameOfWork({
    companyId,
    track,
    monthKey,
    nameOfWork: work,
    fullNames: people.map((p) => String(p.fullName || "")),
  });

  if (!missing.length) {
    const refreshed =
      orphans.length || blankToClaim.length
        ? await listLabourPayments({
            companyId,
            track,
            monthKey,
            nameOfWork: work,
            financialYear: openFy,
          })
        : { lines: kept };
    return {
      monthKey,
      ...range,
      lines: refreshed.lines,
      attendancePeople,
    };
  }

  const address = String(companyAddress || DEFAULT_ADDRESS).trim() || DEFAULT_ADDRESS;
  const startNo = kept.reduce((max, line) => Math.max(max, Number(line.personNo) || 0), 0) + 1;
  const startSort = kept.reduce((max, line) => Math.max(max, Number(line.sortOrder) || 0), 0) + 1;

  await prisma.$transaction(
    missing.map((person, index) =>
      prisma.labourPaymentLine.create({
        data: {
          companyId,
          track,
          monthKey,
          nameOfWork: work,
          departmentName: String(departmentName || person.departmentName || "").trim(),
          location: String(location || person.location || "").trim(),
          remarks: String(remarks || "").trim(),
          companyAddress: address,
          personNo: startNo + index,
          fullName: person.fullName,
          designation: person.designation || "",
          fromDate: range.from,
          toDate: range.to,
          workingDays: new Prisma.Decimal(num(person.totalWorkingDay || person.presentDays)),
          ratePerDay: new Prisma.Decimal(num(person.wagePerDay)),
          paymentDate: "",
          actualPayment: new Prisma.Decimal(0),
          financialYear: openFy,
          sortOrder: startSort + index,
        },
      }),
    ),
  );

  const refreshed = await listLabourPayments({
    companyId,
    track,
    monthKey,
    nameOfWork: work,
    financialYear: openFy,
  });
  return {
    monthKey,
    ...range,
    lines: refreshed.lines,
    attendancePeople,
  };
}

export async function saveLabourPaymentLine({
  companyId,
  id,
  track,
  monthKey,
  nameOfWork,
  departmentName,
  location,
  remarks,
  companyAddress,
  personNo,
  fullName,
  designation,
  fromDate,
  toDate,
  workingDays,
  ratePerDay,
  paymentDate,
  actualPayment,
  payingThrough,
  paymentMode,
  sortOrder,
  financialYear,
}: {
  companyId: string;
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
}) {
  const name = String(fullName || "").trim();
  if (!name) throw new Error("Enter the person name first.");

  const data = {
    track,
    monthKey,
    nameOfWork: String(nameOfWork || "").trim(),
    departmentName: String(departmentName || "").trim(),
    location: String(location || "").trim(),
    remarks: String(remarks || "").trim(),
    companyAddress: String(companyAddress || DEFAULT_ADDRESS).trim() || DEFAULT_ADDRESS,
    personNo: Number(personNo || 1),
    fullName: name,
    designation: String(designation || "").trim(),
    fromDate: String(fromDate || "").trim(),
    toDate: String(toDate || "").trim(),
    workingDays: new Prisma.Decimal(num(workingDays)),
    ratePerDay: new Prisma.Decimal(num(ratePerDay)),
    paymentDate: String(paymentDate || "").trim(),
    actualPayment: new Prisma.Decimal(num(actualPayment)),
    payingThrough: String(payingThrough || "").trim(),
    paymentMode: String(paymentMode || "").trim(),
    sortOrder: Number(sortOrder || 0),
  };
  const openFy = resolveFinancialYear(financialYear || financialYearFromMonthKey(monthKey));

  if (id) {
    const existing = await prisma.labourPaymentLine.findFirst({
      where: { id, companyId, deletedAt: null },
    });
    if (!existing) throw new Error("Payment line not found.");
    const row = await prisma.labourPaymentLine.update({ where: { id }, data });
    return mapLine(row);
  }

  const count = await prisma.labourPaymentLine.count({
    where: { companyId, track, monthKey, deletedAt: null },
  });
  const row = await prisma.labourPaymentLine.create({
    data: {
      companyId,
      ...data,
      financialYear: openFy,
      personNo: data.personNo || count + 1,
      sortOrder: sortOrder ?? count,
    },
  });
  return mapLine(row);
}

export async function deleteLabourPaymentLine({
  companyId,
  id,
}: {
  companyId: string;
  id: string;
}) {
  const existing = await prisma.labourPaymentLine.findFirst({
    where: { id, companyId, deletedAt: null },
  });
  if (!existing) return { success: true };
  await prisma.labourPaymentLine.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
  return { success: true };
}

/** Rename Name Of Work on every saved payment line for a month sheet. */
export async function renameLabourPaymentSheet({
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
  const result = await prisma.labourPaymentLine.updateMany({
    where,
    data: { nameOfWork: to },
  });
  return { updated: result.count };
}

/** Saved payment sheets (month + name of work) for purchase-style Edit openers. */
export async function listLabourPaymentSheets({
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

  const groups = await prisma.labourPaymentLine.groupBy({
    by: ["monthKey", "nameOfWork"],
    where,
    _count: { _all: true },
    orderBy: [{ monthKey: "asc" }, { nameOfWork: "asc" }],
  });

  return groups.map((g) => ({
    key: `pay:${g.monthKey}|${g.nameOfWork}`,
    monthKey: g.monthKey,
    nameOfWork: g.nameOfWork,
    lineCount: g._count._all,
  }));
}

export { DEFAULT_ADDRESS };
