import { prisma, getTenantPrisma } from "../../lib/db/index.ts";
import { aadhaarDisplayOf, ensurePeople } from "../../lib/personIdentity.ts";
import { findOrCreateDutySite } from "../../lib/nkSites.ts";
import {
  ApplicantStatus,
  EmployeeKind,
  EmployeeStatus,
  EmploymentCategory,
  Prisma,
  WageBasis,
} from "@prisma/client";
import { CHOOSE_CATEGORY_MESSAGE, isEmploymentCategory, isWageBasis } from "@/lib/employmentCategory";

export async function approveApplicantAndCreateEmployee({
  companyId,
  userId,
  applicantId,
  siteId,
  basicRate,
  divisorDays = 26,
  uan,
  esicNo,
  bankName,
  accountNo,
  ifsc,
  branchName,
  securityMoney,
  remark,
  officeApplicantId,
  employmentCategory,
  subContractId,
  wageBasis,
}: {
  companyId: string;
  userId: string;
  applicantId: string;
  siteId?: string;
  basicRate: number;
  divisorDays?: number;
  uan?: string;
  esicNo?: string;
  bankName?: string;
  accountNo?: string;
  ifsc?: string;
  branchName?: string;
  securityMoney?: string;
  remark?: string;
  officeApplicantId?: string;
  employmentCategory?: string;
  subContractId?: string;
  wageBasis?: string;
}) {
  const tenantDb = getTenantPrisma(companyId);

  // 1. Validate applicant under this company
  await ensurePeople(companyId);
  const applicant = await tenantDb.applicant.findFirst({
    where: { id: applicantId, deletedAt: null },
    include: { roleCategory: true, person: { select: { id: true } } },
  });

  if (!applicant) {
    throw new Error("Applicant not found in this company.");
  }

  if (applicant.status === ApplicantStatus.APPROVED) {
    throw new Error("Applicant is already approved.");
  }
  if (applicant.status !== ApplicantStatus.SHORTLISTED) {
    throw new Error("Shortlist this person first. Then you can make them an employee.");
  }

  const formData = (applicant.formData as Record<string, any>) || {};
  const shortlistSiteId = String(formData.shortlistSiteId || siteId || "").trim();
  if (!shortlistSiteId) {
    throw new Error("This person has no duty site from shortlist.");
  }
  const site = await findOrCreateDutySite({
    companyId,
    siteId: shortlistSiteId,
  });

  // 2. Perform conversion inside ONE atomic DB transaction
  const result = await prisma.$transaction(async (tx) => {
    // 2a. Atomic sequential employee code generation with row-level lock
    const seq = await tx.companySequence.findUnique({
      where: { companyId },
    });
    if (!seq) {
      throw new Error("Company sequence configuration missing.");
    }

    // Atomic increment
    const updatedSeq = await tx.companySequence.update({
      where: { companyId },
      data: { nextNumber: { increment: 1 } },
    });

    const currentNumber = updatedSeq.nextNumber - 1;
    const typedId = String(officeApplicantId || "").trim();
    const employeeCode = typedId || `${seq.prefix}-${String(currentNumber).padStart(4, "0")}`;
    if (typedId) {
      const taken = await tx.employee.findFirst({
        where: { companyId, employeeCode: typedId, deletedAt: null },
        select: { id: true },
      });
      if (taken) throw new Error("This Employee ID No. is already used. Please type a different one.");
    }

    // 2b. Bank details and security deposit are collected at approval time
    const bankAccountNo = String(accountNo || formData.accountNo || "").trim();
    const bankIfsc = String(ifsc || formData.ifsc || "").trim();
    const bankBranch = String(branchName || formData.branchName || "").trim();
    const savedBankName = String(bankName || formData.bankName || "").trim();
    const savedSecurity = String(securityMoney ?? formData.securityMoney ?? "").trim();
    if (!savedBankName || !bankAccountNo || !bankIfsc || !bankBranch) {
      throw new Error("Bank details are required when making an employee.");
    }
    if (!savedSecurity) {
      throw new Error("Security deposit amount is required when making an employee.");
    }
    const kind = EmployeeKind.EMPLOYEE;

    const categoryRaw = String(employmentCategory || "").toUpperCase();
    if (!isEmploymentCategory(categoryRaw)) {
      throw new Error(CHOOSE_CATEGORY_MESSAGE);
    }
    const category = categoryRaw as EmploymentCategory;
    let linkedSubContractId: string | null = null;
    let resolvedWageBasis: WageBasis = WageBasis.MONTHLY;
    if (category === EmploymentCategory.SUB_CONTRACTUAL) {
      const subId = String(subContractId || "").trim();
      if (!subId) {
        throw new Error("Select a contractor (party name) for sub-contractual employees.");
      }
      const party = await tx.subContract.findFirst({
        where: { id: subId, companyId, deletedAt: null, active: true },
        select: { id: true },
      });
      if (!party) throw new Error("Selected contractor was not found. Add the party name from the application form (Sub Contract) first.");
      linkedSubContractId = party.id;
      const wageRaw = String(wageBasis || "").toUpperCase();
      if (!isWageBasis(wageRaw)) {
        throw new Error("Select Daily wage employee or Monthly salary employee.");
      }
      resolvedWageBasis = wageRaw as WageBasis;
    } else {
      resolvedWageBasis = WageBasis.MONTHLY;
    }

    if (!Number.isFinite(Number(basicRate)) || Number(basicRate) <= 0) {
      throw new Error(
        resolvedWageBasis === WageBasis.DAILY
          ? "Daily wage amount is required."
          : "Monthly salary amount is required.",
      );
    }

    const resolvedDivisor =
      resolvedWageBasis === WageBasis.DAILY ? 1 : Number(divisorDays) > 0 ? Number(divisorDays) : 26;

    // 2c. Create Employee record copying applicant data
    const employee = await tx.employee.create({
      data: {
        companyId,
        employeeCode,
        applicantId: applicant.id,
        jobRoleId: applicant.jobRoleId,
        roleCategoryId: applicant.roleCategoryId,
        siteId: site.id,
        fullName: applicant.fullName,
        mobile: applicant.mobile,
        email: applicant.email,
        fatherOrHusband: applicant.fatherOrHusband,
        dateOfBirth: applicant.dateOfBirth,
        gender: applicant.gender,
        presentAddress: applicant.presentAddress,
        permanentAddress: applicant.permanentAddress,
        basicRate: new Prisma.Decimal(basicRate),
        divisorDays: resolvedDivisor,
        bankAccountNo,
        bankIfsc,
        bankBranch,
        uan: uan?.trim() || formData.uan || null,
        esicNo: esicNo?.trim() || formData.esiIp || null,
        personId: applicant.personId || applicant.person?.id || null,
        pan: applicant.pan,
        status: EmployeeStatus.ACTIVE,
        kind,
        employmentCategory: category,
        wageBasis: resolvedWageBasis,
        subContractId: linkedSubContractId,
      },
    });

    // 2d. Copy applicant documents to EmployeeDocument records
    const rawDocs = (applicant.documents as any[]) || [];
    for (const doc of rawDocs) {
      const fileKey = String(doc.fileKey || doc.fileData || "");
      if (!fileKey) continue;
      const mimeType =
        doc.mimeType ||
        (fileKey.startsWith("data:") ? fileKey.slice(5, fileKey.indexOf(";")) : "application/octet-stream");
      await tx.employeeDocument.create({
        data: {
          employeeId: employee.id,
          docType: doc.docType || "OTHER",
          fileKey,
          fileName: doc.fileName || "document",
          mimeType: String(mimeType || "application/octet-stream"),
          fileSize: Number(doc.fileSize) || fileKey.length,
        },
      });
    }

    // 2e. Update applicant status to APPROVED
    await tx.applicant.update({
      where: { id: applicant.id },
      data: {
        status: ApplicantStatus.APPROVED,
        formData: {
          ...formData,
          bankName: savedBankName,
          accountNo: bankAccountNo,
          ifsc: bankIfsc,
          branchName: bankBranch,
          securityMoney: savedSecurity,
          officeApplicantId: employeeCode,
        } as Prisma.InputJsonValue,
      },
    });

    // 2f. Add approval remark
    await tx.applicantRemark.create({
      data: {
        applicantId: applicant.id,
        userId,
        remark: remark || `Approved and converted to employee with code ${employeeCode}.`,
      },
    });

    // 2g. Audit log
    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        entityType: "EMPLOYEE",
        entityId: employee.id,
        action: "APPROVE_AND_CONVERT",
        oldValue: { applicantId: applicant.id, status: applicant.status },
        newValue: {
          employeeId: employee.id,
          employeeCode,
          siteId: site.id,
          basicRate,
          kind,
          employmentCategory: category,
          wageBasis: resolvedWageBasis,
          subContractId: linkedSubContractId,
        },
      },
    });

    return employee;
  });

  return result;
}

export async function listEmployees({
  companyId,
  siteId,
  roleId,
  status,
  kind,
  employmentCategory,
  search,
  page = 1,
  limit = 20,
}: {
  companyId: string;
  siteId?: string;
  roleId?: string;
  status?: EmployeeStatus;
  kind?: EmployeeKind;
  employmentCategory?: EmploymentCategory;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const tenantDb = getTenantPrisma(companyId);
  await ensurePeople(companyId);

  const where: any = {
    deletedAt: null,
  };

  if (siteId) where.siteId = siteId;
  if (roleId) where.jobRoleId = roleId;
  if (status) where.status = status;
  if (kind) where.kind = kind;
  if (employmentCategory) where.employmentCategory = employmentCategory;
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { employeeCode: { contains: search, mode: "insensitive" } },
      { mobile: { contains: search } },
      { aadhaarLast4: { contains: search } },
      { person: { aadhaarLast4: { contains: search } } },
    ];
  }

  const [items, total] = await Promise.all([
    tenantDb.employee.findMany({
      where,
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        mobile: true,
        status: true,
        kind: true,
        employmentCategory: true,
        wageBasis: true,
        subContractId: true,
        siteId: true,
        basicRate: true,
        divisorDays: true,
        joiningDate: true,
        pan: true,
        uan: true,
        esicNo: true,
        bankAccountNo: true,
        bankIfsc: true,
        aadhaarLast4: true,
        aadhaarEncrypted: true,
        jobRole: { select: { id: true, name: true, code: true } },
        roleCategory: { select: { id: true, name: true, code: true } },
        site: { select: { id: true, name: true, code: true } },
        subContract: { select: { id: true, name: true } },
        documents: { select: { id: true, docType: true, fileName: true } },
        person: { select: { aadhaarEncrypted: true, aadhaarLast4: true } },
      },
      orderBy: { employeeCode: "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    tenantDb.employee.count({ where }),
  ]);

  const safeItems = items.map(({ aadhaarEncrypted, person, ...emp }) => {
    const { aadhaarLast4, ...rest } = emp;
    return {
      ...rest,
      aadhaarDisplay: aadhaarDisplayOf({ person, aadhaarEncrypted, aadhaarLast4 }),
    };
  });

  return { items: safeItems, total, page, totalPages: Math.ceil(total / limit) };
}

export async function listIdCardEmployees({
  companyId,
  search,
}: {
  companyId: string;
  search?: string;
}) {
  const tenantDb = getTenantPrisma(companyId);
  await ensurePeople(companyId);

  const where: any = { deletedAt: null };
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { employeeCode: { contains: search, mode: "insensitive" } },
      { mobile: { contains: search } },
      { aadhaarLast4: { contains: search } },
      { person: { aadhaarLast4: { contains: search } } },
    ];
  }

  const items = await tenantDb.employee.findMany({
    where,
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      mobile: true,
      status: true,
      employmentCategory: true,
      wageBasis: true,
      basicRate: true,
      divisorDays: true,
      aadhaarLast4: true,
      aadhaarEncrypted: true,
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      site: { select: { name: true } },
      subContract: { select: { name: true } },
      person: { select: { aadhaarEncrypted: true, aadhaarLast4: true } },
    },
    orderBy: { employeeCode: "asc" },
    take: 500,
  });

  return items.map(({ aadhaarEncrypted, person, ...emp }) => {
    const { aadhaarLast4, ...rest } = emp;
    return {
      ...rest,
      aadhaarDisplay: aadhaarDisplayOf({ person, aadhaarEncrypted, aadhaarLast4 }),
    };
  });
}

export async function assignEmployeeSite({
  companyId,
  userId,
  employeeId,
  siteId,
}: {
  companyId: string;
  userId: string;
  employeeId: string;
  siteId: string;
}) {
  const site = await prisma.site.findFirst({
    where: { id: siteId, companyId, active: true },
  });
  if (!site) throw new Error("That duty site was not found for this company.");

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId, deletedAt: null },
  });
  if (!employee) throw new Error("Employee record not found.");

  await prisma.$transaction(async (tx) => {
    await tx.employee.update({
      where: { id: employeeId },
      data: { siteId },
    });
    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        entityType: "EMPLOYEE",
        entityId: employeeId,
        action: "ASSIGN_SITE",
        oldValue: { siteId: employee.siteId },
        newValue: { siteId, siteName: site.name },
      },
    });
  });

  return { success: true, siteId, siteName: site.name };
}

/**
 * Move an existing employee to another category. Pay is kept as it is, unless the change
 * switches between daily and monthly pay; then a new amount is required.
 */
export async function changeEmployeeCategory({
  companyId,
  userId,
  employeeId,
  employmentCategory,
  subContractId,
  wageBasis,
  basicRate,
  divisorDays,
}: {
  companyId: string;
  userId: string;
  employeeId: string;
  employmentCategory?: string;
  subContractId?: string | null;
  wageBasis?: string;
  basicRate?: number;
  divisorDays?: number;
}) {
  const employee = await prisma.employee.findFirst({
    where: { id: String(employeeId || ""), companyId, deletedAt: null },
  });
  if (!employee) throw new Error("Employee not found in this company.");
  if (!isEmploymentCategory(employmentCategory)) throw new Error(CHOOSE_CATEGORY_MESSAGE);

  let nextSubContractId: string | null = null;
  let nextWageBasis: WageBasis = WageBasis.MONTHLY;
  if (employmentCategory === EmploymentCategory.SUB_CONTRACTUAL) {
    const partyId = String(subContractId || "").trim();
    if (!partyId) throw new Error("Select a contractor (party name) for sub-contractual employees.");
    const party = await prisma.subContract.findFirst({
      where: { id: partyId, companyId, deletedAt: null },
      select: { id: true, active: true },
    });
    if (!party || (!party.active && party.id !== employee.subContractId)) {
      throw new Error("Selected contractor was not found.");
    }
    if (!isWageBasis(wageBasis)) {
      throw new Error("Select Daily wage employee or Monthly salary employee.");
    }
    nextSubContractId = party.id;
    nextWageBasis = wageBasis;
  }

  let nextRate = employee.basicRate;
  let nextDivisor = employee.divisorDays;
  if (nextWageBasis !== employee.wageBasis) {
    const amount = Number(basicRate);
    const daily = nextWageBasis === WageBasis.DAILY;
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(daily ? "Daily wage amount is required." : "Monthly salary amount is required.");
    }
    const days = Number(divisorDays);
    if (!daily && (!Number.isInteger(days) || days < 1 || days > 31)) {
      throw new Error("Divisor days must be between 1 and 31.");
    }
    nextRate = new Prisma.Decimal(amount);
    nextDivisor = daily ? 1 : days;
  }

  const newValue = {
    employmentCategory,
    subContractId: nextSubContractId,
    wageBasis: nextWageBasis,
    basicRate: nextRate,
    divisorDays: nextDivisor,
  };
  await prisma.$transaction([
    prisma.employee.update({ where: { id: employee.id }, data: newValue }),
    prisma.auditLog.create({
      data: {
        companyId,
        userId,
        entityType: "EMPLOYEE",
        entityId: employee.id,
        action: "CHANGE_CATEGORY",
        oldValue: {
          employmentCategory: employee.employmentCategory,
          subContractId: employee.subContractId,
          wageBasis: employee.wageBasis,
          basicRate: employee.basicRate == null ? null : Number(employee.basicRate),
          divisorDays: employee.divisorDays,
        },
        newValue: { ...newValue, basicRate: nextRate == null ? null : Number(nextRate) },
      },
    }),
  ]);

  return { success: true };
}

export async function softDeleteEmployee({
  companyId,
  userId,
  employeeId,
  reason,
}: {
  companyId: string;
  userId: string;
  employeeId: string;
  reason: string;
}) {
  const tenantDb = getTenantPrisma(companyId);

  const employee = await tenantDb.employee.findFirst({
    where: { id: employeeId, deletedAt: null },
  });
  if (!employee) throw new Error("Employee not found in this company.");

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.employee.update({
      where: { id: employeeId },
      data: {
        deletedAt: new Date(),
        status: EmployeeStatus.TERMINATED,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        entityType: "EMPLOYEE",
        entityId: employeeId,
        action: "SOFT_DELETE",
        oldValue: { status: employee.status },
        newValue: { deletedAt: new Date(), reason },
      },
    });

    return res;
  });

  return updated;
}
