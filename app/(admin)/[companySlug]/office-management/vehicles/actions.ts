"use server";

import { officeErrorText, requireOfficeAdmin } from "@/lib/officeAccess";
import { VEHICLE_TABS, VehicleInputError, type VehicleEntryKind, type VehicleTab } from "@/lib/vehicles";
import { deleteVehicleEntry, loadVehicleBook, saveVehicleEntry } from "@/modules/vehicles/services";

const KINDS: VehicleEntryKind[] = ["VEHICLE", "LOG", "FUEL", "SERVICE"];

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
    return {
      vehicles: [],
      rows: [],
      error: officeErrorText("vehicles", error, "Vehicles could not be loaded. Please try again."),
    };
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
    return { error: officeErrorText("vehicles", error, "This could not be saved. Please try again.") };
  }
}

export async function removeVehicle(companySlug: string, kind: VehicleEntryKind, id: string) {
  try {
    const { companyId, userId } = await requireOfficeAdmin(companySlug);
    if (!KINDS.includes(kind)) throw new VehicleInputError("This entry could not be deleted.");
    await deleteVehicleEntry(companyId, userId, kind, String(id));
    return { error: "" };
  } catch (error) {
    return { error: officeErrorText("vehicles", error, "This could not be deleted. Please try again.") };
  }
}
