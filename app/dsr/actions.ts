"use server";

import { prisma } from "@/lib/db";
import { dateOnly, digitsOnly, isIsoDate, sanitizeDsrTasks } from "@/lib/dsr";

async function findEmployee(companySlug: string, employeeCode: string, mobile: string) {
  const company = await prisma.company.findUnique({
    where: { slug: companySlug },
    select: { id: true, slug: true, legalName: true },
  });
  if (!company) throw new Error("Company not found.");

  const code = String(employeeCode || "").trim();
  const phone = digitsOnly(mobile);
  if (!code) throw new Error("Write the employee ID.");
  if (phone.length < 10) throw new Error("Write the mobile number.");

  const employee = await prisma.employee.findFirst({
    where: { companyId: company.id, employeeCode: { equals: code, mode: "insensitive" }, deletedAt: null },
    select: { id: true, employeeCode: true, fullName: true, mobile: true },
  });
  if (!employee || digitsOnly(employee.mobile) !== phone) {
    throw new Error("Employee ID and mobile do not match.");
  }
  return { company, employee };
}

export async function openEmployeeDsr(
  companySlug: string,
  employeeCode: string,
  mobile: string,
  reportDate: string,
) {
  if (!isIsoDate(reportDate)) throw new Error("Choose a valid date.");
  const { company, employee } = await findEmployee(companySlug, employeeCode, mobile);
  const report = await prisma.dailyStatusReport.findUnique({
    where: {
      companyId_employeeId_reportDate: {
        companyId: company.id,
        employeeId: employee.id,
        reportDate: dateOnly(reportDate),
      },
    },
    select: {
      tasks: {
        orderBy: { sortOrder: "asc" },
        select: { taskName: true, duration: true, details: true },
      },
    },
  });
  return {
    companyName: company.legalName,
    employeeCode: employee.employeeCode,
    fullName: employee.fullName,
    tasks: report?.tasks?.length ? report.tasks : [],
  };
}

export async function saveEmployeeDsr(
  companySlug: string,
  employeeCode: string,
  mobile: string,
  reportDate: string,
  tasks: unknown,
) {
  if (!isIsoDate(reportDate)) throw new Error("Choose a valid date.");
  const { company, employee } = await findEmployee(companySlug, employeeCode, mobile);
  const clean = sanitizeDsrTasks(tasks);
  const day = dateOnly(reportDate);

  await prisma.$transaction(async (tx) => {
    const report = await tx.dailyStatusReport.upsert({
      where: {
        companyId_employeeId_reportDate: {
          companyId: company.id,
          employeeId: employee.id,
          reportDate: day,
        },
      },
      create: {
        companyId: company.id,
        employeeId: employee.id,
        reportDate: day,
      },
      update: {},
      select: { id: true },
    });
    await tx.dailyStatusTask.deleteMany({ where: { reportId: report.id } });
    await tx.dailyStatusTask.createMany({
      data: clean.map((task, index) => ({
        reportId: report.id,
        taskName: task.taskName,
        duration: task.duration,
        details: task.details,
        sortOrder: index,
      })),
    });
  });

  return { success: true, fullName: employee.fullName };
}
