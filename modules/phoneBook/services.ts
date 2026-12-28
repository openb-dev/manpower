import { ApplicantStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ensurePeople } from "@/lib/personIdentity";
import { canAccessModule } from "@/lib/officeRoles";
import { extraPostLabel } from "@/modules/applicants/services";

export type PhoneBookTab = "EMPLOYEES" | "NEW" | "SHORTLISTED";

const APPLICANT_TAB_STATUS = {
  NEW: ApplicantStatus.NEW,
  SHORTLISTED: ApplicantStatus.SHORTLISTED,
} as const;

/** Applicant contacts are only for roles that can open the applicants page. */
export function phoneBookTabsFor(role: string): PhoneBookTab[] {
  return canAccessModule(role, "applicants") ? ["EMPLOYEES", "NEW", "SHORTLISTED"] : ["EMPLOYEES"];
}

function imageOnly(value: unknown) {
  const src = String(value || "");
  return src.startsWith("data:image") ? src : "";
}

function employeeWhere(companyId: string, q: string): Prisma.EmployeeWhereInput {
  return {
    companyId,
    deletedAt: null,
    status: { in: ["ACTIVE", "ON_LEAVE"] },
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { mobile: { contains: q } },
            { email: { contains: q, mode: "insensitive" } },
            { employeeCode: { contains: q, mode: "insensitive" } },
            { presentAddress: { contains: q, mode: "insensitive" } },
            { jobRole: { name: { contains: q, mode: "insensitive" } } },
            { roleCategory: { name: { contains: q, mode: "insensitive" } } },
            { site: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
}

function applicantWhere(companyId: string, status: ApplicantStatus, q: string): Prisma.ApplicantWhereInput {
  const inForm = (key: string): Prisma.ApplicantWhereInput => ({
    formData: { path: [key], string_contains: q, mode: "insensitive" },
  });
  return {
    companyId,
    deletedAt: null,
    status,
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { mobile: { contains: q } },
            { email: { contains: q, mode: "insensitive" } },
            { applicationNo: { contains: q, mode: "insensitive" } },
            { presentAddress: { contains: q, mode: "insensitive" } },
            { jobRole: { name: { contains: q, mode: "insensitive" } } },
            { roleCategory: { name: { contains: q, mode: "insensitive" } } },
            inForm("shortlistSiteName"),
            inForm("preferredSiteName"),
          ],
        }
      : {}),
  };
}

async function listEmployeeContacts(companyId: string, q: string) {
  const rows = await prisma.employee.findMany({
    where: employeeWhere(companyId, q),
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      mobile: true,
      email: true,
      fatherOrHusband: true,
      presentAddress: true,
      permanentAddress: true,
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      site: { select: { name: true } },
      documents: { where: { docType: "PHOTO" }, take: 1, select: { fileKey: true } },
    },
    orderBy: [{ fullName: "asc" }, { employeeCode: "asc" }],
  });

  return rows.map((emp) => ({
    id: emp.id,
    code: emp.employeeCode || "",
    name: emp.fullName || "",
    designation: [emp.jobRole?.name, emp.roleCategory?.name].filter(Boolean).join(" / "),
    phone: emp.mobile || "",
    whatsapp: emp.mobile || "",
    email: emp.email || "",
    address: emp.presentAddress || emp.permanentAddress || "",
    reference: emp.fatherOrHusband || emp.employeeCode || "",
    siteLocation: emp.site?.name || "",
    photoData: imageOnly(emp.documents[0]?.fileKey),
  }));
}

/** Reads only the photo, so Aadhaar/PAN scans in the same column are not loaded. */
async function applicantPhotos(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await prisma.$queryRaw<{ id: string; photo: string | null }[]>`
    SELECT a.id,
      COALESCE(
        NULLIF(a.form_data->>'photo', ''),
        (
          SELECT COALESCE(d->>'fileData', d->>'fileKey')
          FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(a.documents) = 'array' THEN a.documents ELSE '[]'::jsonb END
          ) AS d
          WHERE UPPER(d->>'docType') = 'PHOTO'
          LIMIT 1
        )
      ) AS photo
    FROM applicants a
    WHERE a.id IN (${Prisma.join(ids)})
  `;
  return new Map(rows.map((row) => [row.id, imageOnly(row.photo)]));
}

async function listApplicantContacts(companyId: string, status: ApplicantStatus, q: string) {
  const rows = await prisma.applicant.findMany({
    where: applicantWhere(companyId, status, q),
    select: {
      id: true,
      applicationNo: true,
      fullName: true,
      mobile: true,
      email: true,
      fatherOrHusband: true,
      presentAddress: true,
      permanentAddress: true,
      formData: true,
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
    },
    orderBy: [{ fullName: "asc" }, { applicationNo: "asc" }],
  });
  const photos = await applicantPhotos(rows.map((row) => row.id));

  return rows.map((app) => {
    const fd = (app.formData || {}) as Record<string, any>;
    return {
      id: app.id,
      code: app.applicationNo || String(fd.applicationNo || ""),
      name: app.fullName || "",
      designation: [app.jobRole?.name, extraPostLabel(fd) || app.roleCategory?.name].filter(Boolean).join(" / "),
      phone: app.mobile || "",
      whatsapp: app.mobile || "",
      email: app.email || "",
      address: app.presentAddress || app.permanentAddress || "",
      reference: String(fd.reference || "").trim() || app.fatherOrHusband || "",
      siteLocation: String(fd.shortlistSiteName || fd.preferredSiteName || fd.preferredSiteOther || ""),
      photoData: photos.get(app.id) || "",
    };
  });
}

/** Phone book is a live view of employees and applicants — no separate add/edit store. */
export async function listPhoneBook(
  companyId: string,
  role: string,
  { tab, search }: { tab?: string; search?: string } = {},
) {
  const tabs = phoneBookTabsFor(role);
  const wanted = String(tab || "EMPLOYEES").toUpperCase() as PhoneBookTab;
  if (!tabs.includes(wanted)) throw new Error("Forbidden: You do not have access to these contacts.");

  await ensurePeople(companyId);
  const q = String(search || "").trim();

  const [rows, totals] = await Promise.all([
    wanted === "EMPLOYEES"
      ? listEmployeeContacts(companyId, q)
      : listApplicantContacts(companyId, APPLICANT_TAB_STATUS[wanted], q),
    Promise.all(
      tabs.map((id) =>
        id === "EMPLOYEES"
          ? prisma.employee.count({ where: employeeWhere(companyId, q) })
          : prisma.applicant.count({ where: applicantWhere(companyId, APPLICANT_TAB_STATUS[id], q) }),
      ),
    ),
  ]);

  return { rows, tabs: tabs.map((id, i) => ({ id, count: totals[i] })) };
}
