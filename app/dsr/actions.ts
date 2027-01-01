"use server";

import { auth } from "@/lib/auth";
import { canEnterCompany } from "@/lib/access";
import { prisma } from "@/lib/db";
import { dateOnly, DsrInputError, isIsoDate, sanitizeDsrTasks, type DsrTask } from "@/lib/dsr";
import { canAccessModule } from "@/lib/officeRoles";

export type DsrEmployeeSummary = {
  id: string;
  employeeCode: string;
  fullName: string;
  mobile: string;
  email: string;
  designation: string;
  employmentCategory: string;
  isOfficeEmployee: boolean;
};

export type DsrRecentReport = {
  id: string;
  reportDate: string;
  updatedAt: string;
  tasks: DsrTask[];
};

export type DsrPageData = {
  companyName: string;
  reportDate: string;
  user: {
    name: string;
    email: string;
    role: string;
  };
  employee: DsrEmployeeSummary | null;
  tasks: DsrTask[];
  recentReports: DsrRecentReport[];
  canViewAll: boolean;
};

export type DsrListRow = {
  id: string;
  reportId: string;
  reportDate: string;
  employeeCode: string;
  fullName: string;
  mobile: string;
  designation: string;
  taskName: string;
  duration: string;
  details: string;
};

const EMPLOYEE_SELECT = {
  id: true,
  companyId: true,
  employeeCode: true,
  fullName: true,
  mobile: true,
  email: true,
  employmentCategory: true,
  deletedAt: true,
  jobRole: { select: { name: true } },
  roleCategory: { select: { name: true } },
} as const;

function toIsoDay(value: Date) {
  return value.toISOString().slice(0, 10);
}

function toEmployeeSummary(emp: {
  id: string;
  employeeCode: string;
  fullName: string;
  mobile: string;
  email: string | null;
  employmentCategory: string;
  jobRole: { name: string } | null;
  roleCategory: { name: string } | null;
}): DsrEmployeeSummary {
  return {
    id: emp.id,
    employeeCode: emp.employeeCode,
    fullName: emp.fullName,
    mobile: emp.mobile,
    email: emp.email || "",
    designation: emp.roleCategory?.name || emp.jobRole?.name || "",
    employmentCategory: emp.employmentCategory,
    isOfficeEmployee: emp.employmentCategory === "OFFICE_EMPLOYEE",
  };
}

function dsrErrorText(area: string, error: unknown, fallback: string) {
  if (error instanceof DsrInputError) return error.message;
  console.error(`[${area}]`, error);
  const code = (error as { code?: string } | null)?.code;
  if (code === "P2021" || code === "P2022") {
    return "The Daily Service Record table is not ready on the server yet. Please run database migration and try again.";
  }
  return fallback;
}

async function requireDsrSession(companySlug: string) {
  const session = await auth();
  const sessionUser = session?.user as { id?: string; role?: string; companyId?: string | null } | undefined;
  if (!sessionUser?.id) {
    throw new DsrInputError("Please log in to access Daily Service Record.");
  }

  const company = await prisma.company.findUnique({
    where: { slug: String(companySlug || "") },
    select: { id: true, slug: true, legalName: true },
  });
  if (!company) {
    throw new DsrInputError("Company not found.");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: String(sessionUser.id) },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      companyId: true,
      active: true,
      employee: { select: EMPLOYEE_SELECT },
    },
  });
  if (!dbUser || !dbUser.active) {
    throw new DsrInputError("Please log in again.");
  }
  if (!canEnterCompany(dbUser, company.id) || !canAccessModule(String(dbUser.role), "dsr")) {
    throw new DsrInputError("You do not have access to this company's Daily Service Record.");
  }

  let employee: DsrEmployeeSummary | null = null;
  if (dbUser.employee && !dbUser.employee.deletedAt && dbUser.employee.companyId === company.id) {
    employee = toEmployeeSummary(dbUser.employee);
  } else if (dbUser.email) {
    const matches = await prisma.employee.findMany({
      where: {
        companyId: company.id,
        deletedAt: null,
        email: { equals: dbUser.email, mode: "insensitive" },
      },
      select: EMPLOYEE_SELECT,
      take: 2,
    });
    if (matches.length === 1) {
      employee = toEmployeeSummary(matches[0]);
    }
  }

  return {
    company,
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: String(dbUser.role),
    },
    employee,
    canViewAll: canAccessModule(String(dbUser.role), "office-admin"),
  };
}

/** Loads the logged-in employee's auto-captured details, tasks for `reportDate`, and recent entries. */
export async function loadCurrentEmployeeDsr(
  companySlug: string,
  reportDate: string,
): Promise<{ data: DsrPageData | null; error: string }> {
  try {
    if (!isIsoDate(reportDate)) throw new DsrInputError("Choose a valid date.");
    const ctx = await requireDsrSession(companySlug);

    let tasks: DsrTask[] = [];
    let recentReports: DsrRecentReport[] = [];

    if (ctx.employee && ctx.employee.isOfficeEmployee) {
      const [report, recent] = await Promise.all([
        prisma.dailyStatusReport.findUnique({
          where: {
            companyId_employeeId_reportDate: {
              companyId: ctx.company.id,
              employeeId: ctx.employee.id,
              reportDate: dateOnly(reportDate),
            },
          },
          select: {
            tasks: {
              orderBy: { sortOrder: "asc" },
              select: { taskName: true, duration: true, details: true },
            },
          },
        }),
        prisma.dailyStatusReport.findMany({
          where: {
            companyId: ctx.company.id,
            employeeId: ctx.employee.id,
          },
          orderBy: { reportDate: "desc" },
          take: 15,
          select: {
            id: true,
            reportDate: true,
            updatedAt: true,
            tasks: {
              orderBy: { sortOrder: "asc" },
              select: { taskName: true, duration: true, details: true },
            },
          },
        }),
      ]);

      tasks = report?.tasks || [];
      recentReports = recent.map((item) => ({
        id: item.id,
        reportDate: toIsoDay(item.reportDate),
        updatedAt: item.updatedAt.toISOString(),
        tasks: item.tasks,
      }));
    }

    return {
      data: {
        companyName: ctx.company.legalName,
        reportDate,
        user: {
          name: ctx.user.name,
          email: ctx.user.email,
          role: ctx.user.role,
        },
        employee: ctx.employee,
        tasks,
        recentReports,
        canViewAll: ctx.canViewAll,
      },
      error: "",
    };
  } catch (error) {
    return {
      data: null,
      error: dsrErrorText("dsr:load", error, "The Daily Service Record could not be loaded. Please try again."),
    };
  }
}

/** Saves the logged-in employee's Daily Service Record for `reportDate`. */
export async function saveCurrentEmployeeDsr(
  companySlug: string,
  reportDate: string,
  tasks: unknown,
): Promise<{
  data: { reportDate: string; employeeCode: string; fullName: string; taskCount: number } | null;
  error: string;
}> {
  try {
    if (!isIsoDate(reportDate)) throw new DsrInputError("Choose a valid date.");
    const ctx = await requireDsrSession(companySlug);
    if (!ctx.employee) {
      throw new DsrInputError(
        "Your login account is not linked to an employee record yet. Please ask the administrator to link your account.",
      );
    }
    if (!ctx.employee.isOfficeEmployee) {
      throw new DsrInputError(
        "Daily Service Record (DSR) is only for Office Employees. Please ask the administrator if your employment category needs to be updated.",
      );
    }

    const clean = sanitizeDsrTasks(tasks);
    const day = dateOnly(reportDate);
    const employeeId = ctx.employee.id;

    await prisma.$transaction(async (tx) => {
      const report = await tx.dailyStatusReport.upsert({
        where: {
          companyId_employeeId_reportDate: {
            companyId: ctx.company.id,
            employeeId,
            reportDate: day,
          },
        },
        create: {
          companyId: ctx.company.id,
          employeeId,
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

    return {
      data: {
        reportDate,
        employeeCode: ctx.employee.employeeCode,
        fullName: ctx.employee.fullName,
        taskCount: clean.length,
      },
      error: "",
    };
  } catch (error) {
    return {
      data: null,
      error: dsrErrorText("dsr:save", error, "The Daily Service Record could not be saved. Please try again."),
    };
  }
}

/** Loads submitted Daily Service Records across the company for admins. */
export async function loadCompanyDsrList(
  companySlug: string,
  filter: { reportDate?: string; search?: string } = {},
): Promise<{ data: { companyName: string; rows: DsrListRow[] } | null; error: string }> {
  try {
    const ctx = await requireDsrSession(companySlug);
    if (!ctx.canViewAll) {
      throw new DsrInputError("You do not have access to view all employees' DSR entries.");
    }

    const reportDate = String(filter.reportDate || "").trim();
    const search = String(filter.search || "").trim().toLowerCase();

    const whereDate = reportDate && isIsoDate(reportDate) ? dateOnly(reportDate) : undefined;

    const reports = await prisma.dailyStatusReport.findMany({
      where: {
        companyId: ctx.company.id,
        employee: { employmentCategory: "OFFICE_EMPLOYEE", deletedAt: null },
        ...(whereDate ? { reportDate: whereDate } : {}),
      },
      orderBy: [{ reportDate: "desc" }, { updatedAt: "desc" }],
      take: whereDate ? 500 : 200,
      select: {
        id: true,
        reportDate: true,
        employee: {
          select: {
            employeeCode: true,
            fullName: true,
            mobile: true,
            jobRole: { select: { name: true } },
            roleCategory: { select: { name: true } },
          },
        },
        tasks: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, taskName: true, duration: true, details: true },
        },
      },
    });

    const rows: DsrListRow[] = [];
    for (const report of reports) {
      const dateText = toIsoDay(report.reportDate);
      const designation = report.employee.roleCategory?.name || report.employee.jobRole?.name || "";
      for (const task of report.tasks) {
        if (search) {
          const hay = [
            report.employee.employeeCode,
            report.employee.fullName,
            report.employee.mobile,
            designation,
            task.taskName,
            task.duration,
            task.details,
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(search)) continue;
        }
        rows.push({
          id: task.id,
          reportId: report.id,
          reportDate: dateText,
          employeeCode: report.employee.employeeCode,
          fullName: report.employee.fullName,
          mobile: report.employee.mobile,
          designation,
          taskName: task.taskName,
          duration: task.duration,
          details: task.details,
        });
      }
    }

    return {
      data: {
        companyName: ctx.company.legalName,
        rows,
      },
      error: "",
    };
  } catch (error) {
    return {
      data: null,
      error: dsrErrorText("dsr:list", error, "Submitted Daily Service Records could not be loaded."),
    };
  }
}
