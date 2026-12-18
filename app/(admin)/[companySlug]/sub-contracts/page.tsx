import { redirect } from "next/navigation";

/** Sub-contracts are added from the application form (Sub Contract option). */
export default async function SubContractsRedirectPage({
  params,
}: {
  params: Promise<{ companySlug: string }>;
}) {
  const { companySlug } = await params;
  redirect(`/apply/${companySlug}?fill=admin`);
}
