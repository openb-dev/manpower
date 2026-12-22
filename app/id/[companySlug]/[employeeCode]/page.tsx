import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { applicantPhotoUrl } from "@/lib/applicantFormFields";
import { formatIdCardDate, idCardCompany } from "@/lib/idCard";
import { isNkCompany, NK_LOGO_SRC } from "@/lib/nkLogo";

function text(value: unknown) {
  return String(value ?? "").trim();
}

function designationOf(job?: string | null, category?: string | null) {
  const role = text(job);
  const cat = text(category);
  if (cat && !/^(others|civilian|general .+)$/i.test(cat)) return cat;
  return role || cat || "—";
}

export default async function EmployeeIdVerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ companySlug: string; employeeCode: string }>;
  searchParams: Promise<{ valid?: string }>;
}) {
  const { companySlug, employeeCode } = await params;
  const { valid } = await searchParams;
  const code = decodeURIComponent(employeeCode || "").trim();
  const slug = decodeURIComponent(companySlug || "").trim();
  if (!slug || !code) notFound();

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, slug: true, legalName: true, shortName: true, active: true },
  });
  if (!company || !company.active) notFound();

  const employee = await prisma.employee.findFirst({
    where: { companyId: company.id, employeeCode: code, deletedAt: null },
    select: {
      employeeCode: true,
      fullName: true,
      fatherOrHusband: true,
      dateOfBirth: true,
      mobile: true,
      status: true,
      jobRole: { select: { name: true } },
      roleCategory: { select: { name: true } },
      site: { select: { name: true } },
      documents: {
        where: { docType: "PHOTO" },
        take: 1,
        select: { docType: true, fileKey: true },
      },
      applicant: {
        select: {
          fatherOrHusband: true,
          dateOfBirth: true,
          formData: true,
          documents: true,
        },
      },
    },
  });
  if (!employee) notFound();

  const brand = idCardCompany(company.slug, company);
  const photo = applicantPhotoUrl({
    documents: employee.documents,
    applicantDocuments: employee.applicant?.documents,
    formData: employee.applicant?.formData,
  });
  const validUpto = formatIdCardDate(valid) || "—";
  const active = employee.status === "ACTIVE" || employee.status === "ON_LEAVE";
  const rows = [
    ["Name", employee.fullName],
    ["Father Name", employee.fatherOrHusband || employee.applicant?.fatherOrHusband || "—"],
    ["Designation", designationOf(employee.jobRole?.name, employee.roleCategory?.name)],
    ["EMP. ID.", employee.employeeCode],
    ["D.O.B", formatIdCardDate(employee.dateOfBirth || employee.applicant?.dateOfBirth) || "—"],
    ["Valid upto", validUpto],
    ["Mobile", employee.mobile || "—"],
    ["UNIT", employee.site?.name || "—"],
    ["Status", active ? "Valid employee" : employee.status],
  ];

  return (
    <main className="min-h-dvh bg-[#e8eef7] px-4 py-8 text-slate-900">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-lg">
        <div className="bg-[#0b6cb5] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            {isNkCompany(company.slug) ? (
              <img src={NK_LOGO_SRC} alt="" className="h-12 w-12 object-contain" />
            ) : null}
            <div>
              <div className="text-lg font-black tracking-wide">{brand.name}</div>
              <div className="text-xs font-semibold text-blue-100">Employee identity verification</div>
            </div>
          </div>
        </div>

        <div className="px-5 py-5">
          <div className="mb-4 flex items-center gap-4">
            <div className="h-24 w-20 overflow-hidden rounded-xl border-2 border-[#1e3a8a] bg-slate-100">
              {photo ? (
                <img src={photo} alt={employee.fullName} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-[10px] font-bold text-slate-400">PHOTO</div>
              )}
            </div>
            <div>
              <div className="text-xl font-black text-[#1e2a78]">{employee.fullName}</div>
              <div className="font-mono text-sm font-bold text-blue-700">{employee.employeeCode}</div>
              <div
                className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                }`}
              >
                {active ? "Card holder is an active employee" : "Card is not currently active"}
              </div>
            </div>
          </div>

          <dl className="space-y-2">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[110px_1fr] gap-2 border-b border-slate-100 py-1.5 text-sm">
                <dt className="font-bold text-[#1e2a78]">{label}</dt>
                <dd className="font-semibold text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </main>
  );
}
