/**
 * One-time: stamp financialYear on Work Index rows that still have null.
 * Run: npx tsx scripts/backfill-financial-year.ts
 */
import { PrismaClient } from "@prisma/client";
import { financialYearFromDate, financialYearFromMonthKey } from "../lib/financialYear.ts";

const prisma = new PrismaClient();

async function main() {
  let contracts = 0;
  let purchases = 0;
  let reports = 0;
  let attendance = 0;
  let payments = 0;

  const contractRows = await prisma.contract.findMany({
    where: { financialYear: null },
    select: { id: true, awardedDate: true, tenderOpening: true, createdAt: true },
  });
  for (const row of contractRows) {
    const date = row.awardedDate || row.tenderOpening || row.createdAt;
    await prisma.contract.update({
      where: { id: row.id },
      data: { financialYear: financialYearFromDate(date) },
    });
    contracts += 1;
  }

  const purchaseRows = await prisma.purchase.findMany({
    where: { financialYear: null },
    select: { id: true, purchaseDate: true, createdAt: true },
  });
  for (const row of purchaseRows) {
    const date = row.purchaseDate || row.createdAt;
    await prisma.purchase.update({
      where: { id: row.id },
      data: { financialYear: financialYearFromDate(date) },
    });
    purchases += 1;
  }

  const reportRows = await prisma.workProgressReport.findMany({
    where: { financialYear: null },
    select: { id: true, reportDate: true, createdAt: true },
  });
  for (const row of reportRows) {
    const date = row.reportDate || row.createdAt;
    await prisma.workProgressReport.update({
      where: { id: row.id },
      data: { financialYear: financialYearFromDate(date) },
    });
    reports += 1;
  }

  const attendanceRows = await prisma.labourAttendanceRow.findMany({
    where: { financialYear: null },
    select: { id: true, monthKey: true },
  });
  for (const row of attendanceRows) {
    await prisma.labourAttendanceRow.update({
      where: { id: row.id },
      data: { financialYear: financialYearFromMonthKey(row.monthKey) },
    });
    attendance += 1;
  }

  const paymentRows = await prisma.labourPaymentLine.findMany({
    where: { financialYear: null },
    select: { id: true, monthKey: true },
  });
  for (const row of paymentRows) {
    await prisma.labourPaymentLine.update({
      where: { id: row.id },
      data: { financialYear: financialYearFromMonthKey(row.monthKey) },
    });
    payments += 1;
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        contracts,
        purchases,
        reports,
        attendance,
        payments,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
