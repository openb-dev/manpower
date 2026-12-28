"use server";

import { auth } from "@/lib/auth";
import { canEnterCompany } from "@/lib/access";
import { prisma } from "@/lib/db";
import { canAccessModule } from "@/lib/officeRoles";
import { VEHICLE_TABS, VehicleInputError, type VehicleEntryKind, type VehicleTab } from "@/lib/vehicles";
import { deleteVehicleEntry, loadVehicleBook, saveVehicleEntry } from "@/modules/vehicles/services";

const KINDS: VehicleEntryKind[] = ["VEHICLE", "LOG", "FUEL", "SERVICE"];

async function requireOfficeAdmin(companySlug: string) {
  const session = await auth();
  const user = session?.user as { id?: string; role?: string; companyId?: string | null } | undefined;
  if (!user) throw new VehicleInputError("Please log in again.");
  const company = await prisma.company.findUnique({ where: { slug: String(companySlug) }, select: { id: true } });
  if (!company || !canEnterCompany(user, company.id) || !canAccessModule(String(user.role), "office-admin")) {
    throw new VehicleInputError("You do not have access to Office Management.");
  }
  return { companyId: company.id, userId: user.id || null };
}

/** Thrown messages are hidden in production, so errors go back as a value. */
function errorText(error: unknown, fallback: string) {
  if (error instanceof VehicleInputError) return error.message;
  console.error("[vehicles]", error);
  return fallback;
}

export async function loadVehicles(
  companySlug: string,
  tab: VehicleTab,
  filter: { vehicleId?: string; from?: string; to?: string },
) {
  try {
    const { companyId } = await requireOfficeAdmin(companySlug);
    const safeTab = VEHICLE_TABS.some((item) => item.id === tab) ? tab : "HISTORY";
    const data = await loadVehicleBook(companyId, safeTab, {
      vehicleId: String(filter?.vehicleId || ""),
      from: String(filter?.from || ""),
      to: String(filter?.to || ""),
    });
    return { ...data, error: "" };
  } catch (error) {
    return { vehicles: [], rows: [], error: errorText(error, "Vehicles could not be loaded. Please try again.") };
  }
}

export async function saveVehicle(
  companySlug: string,
  kind: VehicleEntryKind,
  id: string | null,
  input: Record<string, string>,
) {
  try {
    const { companyId, userId } = await requireOfficeAdmin(companySlug);
    if (!KINDS.includes(kind)) throw new VehicleInputError("This entry could not be saved.");
    await saveVehicleEntry(companyId, userId, kind, id ? String(id) : null, input || {});
    return { error: "" };
  } catch (error) {
    return { error: errorText(error, "This could not be saved. Please try again.") };
  }
}

export async function removeVehicle(companySlug: string, kind: VehicleEntryKind, id: string) {
  try {
    const { companyId, userId } = await requireOfficeAdmin(companySlug);
    if (!KINDS.includes(kind)) throw new VehicleInputError("This entry could not be deleted.");
    await deleteVehicleEntry(companyId, userId, kind, String(id));
    return { error: "" };
  } catch (error) {
    return { error: errorText(error, "This could not be deleted. Please try again.") };
  }
}
