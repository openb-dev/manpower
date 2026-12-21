import { prisma } from "@/lib/db";
import { ensurePeople } from "@/lib/personIdentity";

function mapEmployeeRow(emp: {
  id: string;
  employeeCode: string;
  fullName: string;
  mobile: string;
  email: string | null;
  fatherOrHusband: string | null;
  presentAddress: string | null;
  permanentAddress: string | null;
  status: string;
  jobRole: { name: string } | null;
  roleCategory: { name: string } | null;
  site: { name: string } | null;
  documents: { fileKey: string; docType: string }[];
}) {
  const photoDoc = (emp.documents || []).find((d) => String(d.docType || "").toUpperCase() === "PHOTO");
  const photoData = String(photoDoc?.fileKey || "");
  const designation = [emp.jobRole?.name, emp.roleCategory?.name].filter(Boolean).join(" / ");
  return {
    id: emp.id,
    employeeCode: emp.employeeCode || "",
    name: emp.fullName || "",
    designation,
    phone: emp.mobile || "",
    whatsapp: emp.mobile || "",
    email: emp.email || "",
    address: emp.presentAddress || emp.permanentAddress || "",
    reference: emp.fatherOrHusband || emp.employeeCode || "",
    siteLocation: emp.site?.name || "",
    photoData: photoData.startsWith("data:image") ? photoData : "",
    status: emp.status,
  };
}

/** Phone book is a live view of employees — no separate add/edit store. */
export async function listPhoneBook(companyId: string, search?: string) {
  await ensurePeople(companyId);
  const q = String(search || "").trim();
  const rows = await prisma.employee.findMany({
    where: {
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
    },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      mobile: true,
      email: true,
      fatherOrHusband: true,
      presentAddress: true,
      permanentAddress: true,
      status: true,
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      site: { select: { name: true } },
      documents: {
        where: { docType: "PHOTO" },
        take: 1,
        select: { fileKey: true, docType: true },
      },
    },
    orderBy: [{ fullName: "asc" }, { employeeCode: "asc" }],
  });

  return rows.map(mapEmployeeRow);
}
