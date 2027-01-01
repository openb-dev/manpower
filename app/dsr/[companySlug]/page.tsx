import { redirect } from "next/navigation";

export default async function EmployeeDsrPage({
  params,
}: {
  params: Promise<{ companySlug: string }>;
}) {
  const { companySlug } = await params;
  redirect(`/${companySlug}/office-management/dsr`);
}
