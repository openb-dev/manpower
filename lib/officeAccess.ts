import { auth } from "@/lib/auth";
import { canEnterCompany } from "@/lib/access";
import { prisma } from "@/lib/db";
import { OfficeInputError } from "@/lib/officeInput";
import { canAccessModule } from "@/lib/officeRoles";

/** Every Office Management server action goes through this check. */
export async function requireOfficeAdmin(companySlug: string) {
  const session = await auth();
  const user = session?.user as { id?: string; role?: string; companyId?: string | null } | undefined;
  if (!user) throw new OfficeInputError("Please log in again.");
  const company = await prisma.company.findUnique({
    where: { slug: String(companySlug) },
    select: { id: true, legalName: true },
  });
  if (!company || !canEnterCompany(user, company.id) || !canAccessModule(String(user.role), "office-admin")) {
    throw new OfficeInputError("You do not have access to Office Management.");
  }
  return { companyId: company.id, companyName: company.legalName, userId: user.id || null };
}

/** Thrown messages are hidden in production, so errors go back as a value. */
export function officeErrorText(area: string, error: unknown, fallback: string) {
  if (error instanceof OfficeInputError) return error.message;
  console.error(`[${area}]`, error);
  return fallback;
}
