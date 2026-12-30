import { redirect } from "next/navigation";
import { EXPENSE_BOOKS } from "@/lib/officeExpenses";

export default async function OfficeExpensesPage({ params }: { params: Promise<{ companySlug: string }> }) {
  const { companySlug } = await params;
  redirect(`/${companySlug}/office-management/expenses/${EXPENSE_BOOKS.STATIONERY.slug}`);
}
