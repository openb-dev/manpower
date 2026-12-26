import { redirect } from "next/navigation";

export default async function OfficeAdministrationDsrRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ companySlug: string }>;
  searchParams: Promise<{ employee?: string }>;
}) {
  const { companySlug } = await params;
  const query = await searchParams;
  const employee = query.employee ? `?employee=${encodeURIComponent(query.employee)}` : "";
  redirect(`/${companySlug}/office-management/dsr${employee}`);
}
